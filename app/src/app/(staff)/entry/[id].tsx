import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { PaymentMethod } from '@philsalon/shared';
import { ApiClientError, toUserErrorMessage } from '@/api/errors';
import { useEntries, useServices, useUpdateEntry, useVoidEntry } from '@/api/hooks';
import {
  AppText,
  ConfirmSheet,
  EntryForm,
  ErrorState,
  LoadingState,
  type ServiceTileItem,
} from '@/components';
import { computeEntryPatchDiff, isEntryFormValid } from '@/domain/entryForm';
import { applyMoneyKey, moneyStringToEditableInput, type KeypadKey } from '@/domain/keypad';
import { useLayout } from '@/hooks/useLayout';
import { useToastStore } from '@/session/toastStore';
import { colors, radii, spacing } from '@/theme';
import { hapticError, hapticSuccess, hapticTap } from '@/utils/haptics';

export default function EditEntryScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { touchTarget, contentMaxWidth } = useLayout();
  const showToast = useToastStore((s) => s.show);

  const params = useLocalSearchParams<{ id?: string; date?: string }>();
  const entryId = typeof params.id === 'string' ? params.id : '';
  const dateParam =
    typeof params.date === 'string' && params.date.length > 0 ? params.date : undefined;

  const entriesQuery = useEntries(dateParam);
  const servicesQuery = useServices(true);
  const updateMutation = useUpdateEntry();
  const voidMutation = useVoidEntry();

  const entry = useMemo(
    () => entriesQuery.data?.items.find((item) => item.id === entryId),
    [entriesQuery.data, entryId],
  );

  const [initializedEntryId, setInitializedEntryId] = useState<string | null>(null);
  const [serviceIds, setServiceIds] = useState<number[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null);
  const [amount, setAmount] = useState('');
  const [tip, setTip] = useState('');

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [voidSheetOpen, setVoidSheetOpen] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  useEffect(() => {
    if (!entry || initializedEntryId === entry.id) return;
    setServiceIds(entry.services.map((s) => s.id));
    setPaymentMethod(entry.paymentMethod);
    setAmount(moneyStringToEditableInput(entry.amount));
    setTip(moneyStringToEditableInput(entry.tip));
    setSubmitError(null);
    setConfirmDiscardOpen(false);
    setInitializedEntryId(entry.id);
  }, [entry, initializedEntryId]);

  const servicesForForm = useMemo<ServiceTileItem[]>(() => {
    const all = servicesQuery.data ?? [];
    const active = all.filter((s) => s.isActive);
    if (!entry) return active;

    const allById = new Map(all.map((s) => [s.id, s]));
    const activeIds = new Set(active.map((s) => s.id));
    const archivedOnEntry: ServiceTileItem[] = [];

    for (const snap of entry.services) {
      if (!activeIds.has(snap.id)) {
        const meta = allById.get(snap.id);
        archivedOnEntry.push({
          id: snap.id,
          name: snap.name,
          icon: meta?.icon ?? '',
          isActive: false,
        });
      }
    }

    return [...active, ...archivedOnEntry];
  }, [servicesQuery.data, entry]);

  const diff = useMemo(() => {
    if (!entry || initializedEntryId !== entry.id) {
      return { hasChanges: false, patch: {} };
    }
    return computeEntryPatchDiff(entry, {
      serviceIds,
      paymentMethod,
      amount,
      tip,
    });
  }, [entry, initializedEntryId, serviceIds, paymentMethod, amount, tip]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (voidSheetOpen || confirmDiscardOpen) {
        return false;
      }
      if (diff.hasChanges && !entry?.isVoided) {
        setConfirmDiscardOpen(true);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [diff.hasChanges, entry?.isVoided, voidSheetOpen, confirmDiscardOpen]);

  const handleToggleService = useCallback(
    (id: number) => {
      setSubmitError((prev) => (prev ? null : prev));
      setServiceIds((prev) => {
        const exists = prev.includes(id);
        if (!exists && prev.length >= 10) {
          showToast('You can select up to 10 services per entry.', 'info');
          return prev;
        }
        return exists ? prev.filter((x) => x !== id) : [...prev, id];
      });
    },
    [showToast],
  );

  const handleSelectPayment = useCallback((method: PaymentMethod) => {
    setSubmitError((prev) => (prev ? null : prev));
    setPaymentMethod(method);
  }, []);

  const handleKeyPress = useCallback((field: 'amount' | 'tip', key: KeypadKey) => {
    setSubmitError((prev) => (prev ? null : prev));
    if (field === 'amount') {
      setAmount((prev) => applyMoneyKey(prev, key));
    } else {
      setTip((prev) => applyMoneyKey(prev, key));
    }
  }, []);

  const requestLeave = () => {
    hapticTap();
    if (diff.hasChanges && !entry?.isVoided) {
      setConfirmDiscardOpen(true);
      return;
    }
    router.back();
  };

  if (entriesQuery.isPending || servicesQuery.isPending) {
    return (
      <View style={styles.root}>
        <LoadingState message="Loading entry..." />
      </View>
    );
  }

  if (entriesQuery.isError || servicesQuery.isError) {
    return (
      <View style={styles.root}>
        <ErrorState
          title="Could not load entry"
          message={toUserErrorMessage(
            entriesQuery.error ?? servicesQuery.error,
            'Check your Wi-Fi connection and retry.',
          )}
          onRetry={() => {
            void entriesQuery.refetch();
            void servicesQuery.refetch();
          }}
        />
      </View>
    );
  }

  if (!entry) {
    return (
      <View style={styles.root}>
        <ErrorState
          title="Entry not found"
          message="This entry could not be found for the selected day."
          retryLabel="Back to My Entries"
          onRetry={() => router.back()}
        />
      </View>
    );
  }

  const formValid = isEntryFormValid({ serviceIds, paymentMethod, amount });
  const canSave = formValid && diff.hasChanges && !entry.isVoided;

  const handleSave = async () => {
    if (!canSave || updateMutation.isPending) return;
    setSubmitError(null);

    try {
      await updateMutation.mutateAsync({ id: entry.id, patch: diff.patch });
      hapticSuccess();
      showToast('Updated', 'success');
      router.back();
    } catch (err) {
      hapticError();
      if (err instanceof ApiClientError) {
        if (err.kind === 'unauthorized') return;
        if (err.status === 409) {
          setSubmitError('This entry is voided');
          void queryClient.invalidateQueries({ queryKey: ['staff', 'entries'] });
          return;
        }
        if (err.status === 403) {
          setSubmitError('You can only edit your own entries');
          void queryClient.invalidateQueries({ queryKey: ['staff', 'entries'] });
          return;
        }
      }
      setSubmitError(toUserErrorMessage(err, 'Could not update entry. Please retry.'));
    }
  };

  const handleConfirmVoid = async () => {
    if (voidMutation.isPending) return;
    setSubmitError(null);

    try {
      await voidMutation.mutateAsync(entry.id);
      hapticSuccess();
      setVoidSheetOpen(false);
      showToast('Entry voided', 'info');
      router.back();
    } catch (err) {
      hapticError();
      setVoidSheetOpen(false);
      if (err instanceof ApiClientError) {
        if (err.kind === 'unauthorized') return;
        if (err.status === 403) {
          setSubmitError('You can only edit your own entries');
          void queryClient.invalidateQueries({ queryKey: ['staff', 'entries'] });
          return;
        }
      }
      setSubmitError(toUserErrorMessage(err, 'Could not void entry. Please retry.'));
    }
  };

  const metaParts = [`Logged at ${entry.dubaiTime}`];
  if (entry.editCount > 0 && entry.editedDubaiTime) {
    metaParts.push(`Edited ${entry.editedDubaiTime}`);
  }

  return (
    <View style={styles.root}>
      <View style={styles.subHeaderOuter}>
        <View style={[styles.subHeaderInner, { maxWidth: contentMaxWidth }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to My Entries"
            onPress={requestLeave}
            style={({ pressed }) => [
              styles.backBtn,
              { minHeight: touchTarget },
              pressed && styles.backBtnPressed,
            ]}
          >
            <Ionicons
              name="chevron-back"
              size={20}
              color={colors.textPrimary}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
            <AppText variant="label" tone="primary">
              My Entries
            </AppText>
          </Pressable>

          <AppText variant="label" tone="accent">
            Edit Entry
          </AppText>
        </View>
      </View>

      <EntryForm
        services={servicesForForm}
        selectedServiceIds={serviceIds}
        onToggleService={handleToggleService}
        paymentMethod={paymentMethod}
        onSelectPaymentMethod={handleSelectPayment}
        amount={amount}
        tip={tip}
        onKeypadPress={handleKeyPress}
        saveLabel="Save Changes"
        saveDisabled={!canSave}
        saving={updateMutation.isPending}
        onSave={() => {
          void handleSave();
        }}
        errorMessage={submitError}
        headerMeta={metaParts.join(' · ')}
        voidButtonLabel={entry.isVoided ? undefined : 'Void entry'}
        voiding={voidMutation.isPending}
        onVoidPress={() => setVoidSheetOpen(true)}
      />

      <ConfirmSheet
        visible={voidSheetOpen}
        title="Void this entry?"
        message="It will no longer count in totals. This cannot be undone by barbers."
        confirmLabel="Void entry"
        confirmVariant="danger"
        loading={voidMutation.isPending}
        onConfirm={() => {
          void handleConfirmVoid();
        }}
        onCancel={() => {
          if (!voidMutation.isPending) setVoidSheetOpen(false);
        }}
      />

      <ConfirmSheet
        visible={confirmDiscardOpen}
        title="Discard unsaved changes?"
        message="You have unsaved edits on this entry."
        confirmLabel="Discard"
        confirmVariant="danger"
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          router.back();
        }}
        onCancel={() => setConfirmDiscardOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  subHeaderOuter: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  subHeaderInner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingRight: spacing.md,
    borderRadius: radii.md,
  },
  backBtnPressed: {
    opacity: 0.7,
  },
});

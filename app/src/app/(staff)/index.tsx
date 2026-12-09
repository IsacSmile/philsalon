import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { PaymentMethod } from '@philsalon/shared';
import { ApiClientError, isConnectivityError, toUserErrorMessage } from '@/api/errors';
import { useCreateEntry, useServices } from '@/api/hooks';
import { EmptyState, EntryForm, ErrorState, LoadingState } from '@/components';
import { isEntryFormValid } from '@/domain/entryForm';
import { toApiMoneyString, type KeypadKey } from '@/domain/keypad';
import { useDraftStore } from '@/session/draftStore';
import { useSessionStore } from '@/session/store';
import { useToastStore } from '@/session/toastStore';
import { colors } from '@/theme';
import { hapticError, hapticSuccess } from '@/utils/haptics';

export default function NewEntryScreen() {
  const router = useRouter();
  const barberId = useSessionStore((s) => s.barber?.id ?? null);
  const showToast = useToastStore((s) => s.show);

  const servicesQuery = useServices(false);
  const createEntryMutation = useCreateEntry();

  const draftHydrated = useDraftStore((s) => s.hydrated);
  const draftBarberId = useDraftStore((s) => s.barberId);
  const serviceIds = useDraftStore((s) => s.serviceIds);
  const paymentMethod = useDraftStore((s) => s.paymentMethod);
  const amount = useDraftStore((s) => s.amount);
  const tip = useDraftStore((s) => s.tip);
  const idempotencyKey = useDraftStore((s) => s.idempotencyKey);
  const prunedNotice = useDraftStore((s) => s.prunedNotice);

  const hydrateForBarber = useDraftStore((s) => s.hydrateForBarber);
  const toggleServiceId = useDraftStore((s) => s.toggleServiceId);
  const setPaymentMethod = useDraftStore((s) => s.setPaymentMethod);
  const pressKey = useDraftStore((s) => s.pressKey);
  const pruneAgainstActiveServices = useDraftStore((s) => s.pruneAgainstActiveServices);
  const resetAfterSave = useDraftStore((s) => s.resetAfterSave);
  const clearPrunedNotice = useDraftStore((s) => s.clearPrunedNotice);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);

  useEffect(() => {
    setSubmitError(null);
    setCanRetry(false);
    if (barberId && (!draftHydrated || draftBarberId !== barberId)) {
      void hydrateForBarber(barberId);
    }
  }, [barberId, draftHydrated, draftBarberId, hydrateForBarber]);

  useEffect(() => {
    if (!draftHydrated || !servicesQuery.data) return;
    const activeIds = new Set(servicesQuery.data.map((s) => s.id));
    pruneAgainstActiveServices(activeIds);
  }, [draftHydrated, servicesQuery.data, pruneAgainstActiveServices]);

  const handleToggleService = useCallback(
    (id: number) => {
      if (prunedNotice) clearPrunedNotice();
      setSubmitError((prev) => (prev ? null : prev));
      const current = useDraftStore.getState().serviceIds;
      const alreadySelected = current.includes(id);
      if (!alreadySelected && current.length >= 10) {
        showToast('You can select up to 10 services per entry.', 'info');
        return;
      }
      toggleServiceId(id);
    },
    [prunedNotice, clearPrunedNotice, showToast, toggleServiceId],
  );

  const handleSelectPaymentMethod = useCallback(
    (method: PaymentMethod) => {
      setSubmitError((prev) => (prev ? null : prev));
      setPaymentMethod(method);
    },
    [setPaymentMethod],
  );

  const handleKeypadPress = useCallback(
    (field: 'amount' | 'tip', key: KeypadKey) => {
      setSubmitError((prev) => (prev ? null : prev));
      pressKey(field, key);
    },
    [pressKey],
  );

  if (servicesQuery.isPending || !draftHydrated) {
    return (
      <View style={styles.root}>
        <LoadingState message="Loading services..." />
      </View>
    );
  }

  if (servicesQuery.isError) {
    return (
      <View style={styles.root}>
        <ErrorState
          title="Could not load services"
          message={toUserErrorMessage(
            servicesQuery.error,
            'Network error. Check your Wi-Fi and retry.',
          )}
          onRetry={() => {
            void servicesQuery.refetch();
          }}
        />
      </View>
    );
  }

  const services = servicesQuery.data ?? [];
  if (services.length === 0) {
    return (
      <View style={styles.root}>
        <EmptyState
          icon="cut-outline"
          title="No services available"
          hint="Add at least one service before logging entries."
          actionLabel="Go to Services"
          onAction={() => router.push('/(staff)/services')}
        />
      </View>
    );
  }

  const formValid = isEntryFormValid({ serviceIds, paymentMethod, amount });

  const handleSave = async () => {
    if (!formValid || !paymentMethod || createEntryMutation.isPending) return;
    setSubmitError(null);
    setCanRetry(false);

    try {
      const saved = await createEntryMutation.mutateAsync({
        serviceIds,
        paymentMethod,
        amount: toApiMoneyString(amount),
        tip: toApiMoneyString(tip, '0.00'),
        idempotencyKey,
      });
      hapticSuccess();
      await resetAfterSave(barberId);
      showToast(`Saved at ${saved.dubaiTime}`, 'success');
    } catch (err) {
      hapticError();
      if (err instanceof ApiClientError && err.kind === 'unauthorized') {
        return;
      }
      setSubmitError(
        toUserErrorMessage(err, 'Could not save entry. Check your connection and retry.'),
      );
      setCanRetry(
        isConnectivityError(err) ||
          (err instanceof ApiClientError && err.kind === 'server'),
      );
    }
  };

  return (
    <View style={styles.root}>
      <EntryForm
        services={services}
        selectedServiceIds={serviceIds}
        onToggleService={handleToggleService}
        paymentMethod={paymentMethod}
        onSelectPaymentMethod={handleSelectPaymentMethod}
        amount={amount}
        tip={tip}
        onKeypadPress={handleKeypadPress}
        saveLabel="Save Entry"
        saveDisabled={!formValid}
        saving={createEntryMutation.isPending}
        onSave={() => {
          void handleSave();
        }}
        errorMessage={submitError}
        onRetry={canRetry ? () => void handleSave() : undefined}
        noticeMessage={prunedNotice}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
});

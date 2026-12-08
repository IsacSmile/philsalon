import { memo, useCallback, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Barber } from '@philsalon/shared';
import { ApiClientError, toUserErrorMessage } from '@/api/errors';
import { useAdminBarbers, useCreateBarber, useUpdateBarber } from '@/api/hooks';
import {
  AppText,
  Button,
  Card,
  ConfirmSheet,
  EmptyState,
  ErrorState,
  SkeletonList,
} from '@/components';
import {
  BARBER_NAME_MAX_LENGTH,
  suggestNextFreeCounter,
  validateBarberName,
  validateCounterNo,
} from '@/domain/adminForms';
import { useLayout } from '@/hooks/useLayout';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useToastStore } from '@/session/toastStore';
import { colors, radii, spacing } from '@/theme';
import { hapticError, hapticSuccess, hapticTap } from '@/utils/haptics';

type CounterKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'BACK';
const COUNTER_ROWS: readonly (readonly CounterKey[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['0', 'BACK'],
];

const BarberAdminRow = memo(function BarberAdminRow({
  barber,
  onRename,
  onToggleActive,
}: {
  barber: Barber;
  onRename: (barber: Barber) => void;
  onToggleActive: (barber: Barber) => void;
}) {
  return (
    <Card style={!barber.isActive ? styles.inactiveCard : undefined}>
      <View style={styles.barberRow}>
        <View style={styles.barberInfo}>
          <View style={styles.counterBadge}>
            <AppText variant="label" tone="accent" tabular dense>
              C{barber.counterNo}
            </AppText>
          </View>
          <View style={styles.flex1}>
            <AppText variant="heading" tone="primary">
              {barber.name}
            </AppText>
            <AppText
              variant="caption"
              tone={barber.isActive ? 'success' : 'secondary'}
              dense
            >
              {barber.isActive ? 'Active' : 'Inactive'}
            </AppText>
          </View>
        </View>

        <View style={styles.rowActions}>
          <Button
            title="Rename"
            variant="secondary"
            onPress={() => onRename(barber)}
            accessibilityLabel={`Rename ${barber.name}`}
          />
          <Button
            title={barber.isActive ? 'Deactivate' : 'Reactivate'}
            variant={barber.isActive ? 'danger' : 'primary'}
            onPress={() => onToggleActive(barber)}
            accessibilityLabel={`${barber.isActive ? 'Deactivate' : 'Reactivate'} ${barber.name}`}
          />
        </View>
      </View>
    </Card>
  );
});

export default function AdminBarbersScreen() {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const { contentMaxWidth, isTablet, isShortHeight, touchTarget } = useLayout();
  const showToast = useToastStore((s) => s.show);

  const barbersQuery = useAdminBarbers();
  const createMutation = useCreateBarber();
  const updateMutation = useUpdateBarber();

  const [sheetVisible, setSheetVisible] = useState(false);
  const [editingBarber, setEditingBarber] = useState<Barber | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [counterInput, setCounterInput] = useState('1');
  const [formServerError, setFormServerError] = useState<string | null>(null);
  const [toggleTarget, setToggleTarget] = useState<Barber | null>(null);

  const barbers = useMemo(() => barbersQuery.data ?? [], [barbersQuery.data]);
  const usedCounters = useMemo(
    () => new Set(barbers.map((b) => b.counterNo)),
    [barbers],
  );

  const openAddSheet = useCallback(() => {
    setEditingBarber(null);
    setNameInput('');
    setCounterInput(String(suggestNextFreeCounter(barbers)));
    setFormServerError(null);
    setSheetVisible(true);
  }, [barbers]);

  const openRenameSheet = useCallback((barber: Barber) => {
    setEditingBarber(barber);
    setNameInput(barber.name);
    setCounterInput(String(barber.counterNo));
    setFormServerError(null);
    setSheetVisible(true);
  }, []);

  const handleRequestToggle = useCallback((barber: Barber) => {
    setToggleTarget(barber);
  }, []);

  const nameValidation = validateBarberName(nameInput);
  const counterValidation = editingBarber
    ? { valid: true, value: editingBarber.counterNo, error: null }
    : validateCounterNo(counterInput, usedCounters);

  const nameChanged = editingBarber
    ? nameValidation.trimmed !== editingBarber.name.trim()
    : true;
  const canSave =
    nameValidation.valid &&
    counterValidation.valid &&
    nameChanged &&
    !createMutation.isPending &&
    !updateMutation.isPending;

  const handleSaveSheet = async () => {
    if (!canSave) return;
    setFormServerError(null);

    try {
      if (editingBarber) {
        await updateMutation.mutateAsync({
          id: editingBarber.id,
          patch: { name: nameValidation.trimmed },
        });
        hapticSuccess();
        setSheetVisible(false);
        showToast('Barber renamed', 'success');
      } else if (counterValidation.value !== null) {
        await createMutation.mutateAsync({
          name: nameValidation.trimmed,
          counterNo: counterValidation.value,
        });
        hapticSuccess();
        setSheetVisible(false);
        showToast('Barber added', 'success');
      }
    } catch (err) {
      hapticError();
      if (err instanceof ApiClientError) {
        if (err.kind === 'unauthorized') {
          setSheetVisible(false);
          return;
        }
        if (err.status === 409) {
          setFormServerError('That counter number is already used.');
          return;
        }
        setFormServerError(toUserErrorMessage(err, 'Could not save barber. Please retry.'));
        return;
      }
      setFormServerError(toUserErrorMessage(err, 'Could not save barber. Please retry.'));
    }
  };

  const handleToggleActive = async () => {
    if (!toggleTarget || updateMutation.isPending) return;
    const target = toggleTarget;
    const nextActive = !target.isActive;

    try {
      await updateMutation.mutateAsync({
        id: target.id,
        patch: { isActive: nextActive },
      });
      hapticSuccess();
      setToggleTarget(null);
      showToast(
        nextActive ? `${target.name} reactivated` : `${target.name} deactivated`,
        'info',
      );
    } catch (err) {
      hapticError();
      setToggleTarget(null);
      if (err instanceof ApiClientError && err.kind === 'unauthorized') {
        return;
      }
      showToast(toUserErrorMessage(err, 'Could not update barber status.'), 'error');
    }
  };

  const handleCounterKey = (key: CounterKey) => {
    hapticTap();
    if (formServerError) setFormServerError(null);
    setCounterInput((prev) => {
      if (key === 'BACK') return prev.slice(0, -1);
      if (prev.length >= 2) return prev;
      if (prev === '' && key === '0') return '';
      return prev === '0' ? key : `${prev}${key}`;
    });
  };

  const saving = createMutation.isPending || updateMutation.isPending;

  return (
    <View style={styles.root}>
      <View style={[styles.container, { maxWidth: contentMaxWidth }]}>
        <View style={[styles.headerRow, isTablet && styles.headerTablet]}>
          <View style={styles.flex1}>
            <AppText variant="title" tone="primary">
              Barbers
            </AppText>
            <AppText variant="caption" tone="secondary">
              {barbers.filter((b) => b.isActive).length} active · {barbers.length} total
            </AppText>
          </View>
          <Button title="Add barber" variant="primary" onPress={openAddSheet} />
        </View>

        {barbersQuery.isPending ? (
          <SkeletonList rows={4} label="Loading barbers" />
        ) : barbersQuery.isError ? (
          <ErrorState
            title="Could not load barbers"
            message={toUserErrorMessage(barbersQuery.error, 'Could not load barbers. Tap retry.')}
            onRetry={() => {
              void barbersQuery.refetch();
            }}
          />
        ) : (
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              barbers.length === 0 && styles.emptyScroll,
              isTablet && styles.headerTablet,
            ]}
            refreshControl={
              <RefreshControl
                refreshing={barbersQuery.isRefetching}
                onRefresh={() => {
                  void barbersQuery.refetch();
                }}
                tintColor={colors.accent}
                colors={[colors.accent]}
              />
            }
          >
            {barbers.length === 0 ? (
              <EmptyState
                icon="people-outline"
                title="No barbers yet"
                hint="Add your first barber and counter number."
                actionLabel="Add barber"
                onAction={openAddSheet}
              />
            ) : (
              barbers.map((barber) => (
                <BarberAdminRow
                  key={barber.id}
                  barber={barber}
                  onRename={openRenameSheet}
                  onToggleActive={handleRequestToggle}
                />
              ))
            )}
          </ScrollView>
        )}
      </View>

      <Modal
        visible={sheetVisible}
        transparent
        animationType={reduceMotion ? 'none' : isTablet ? 'fade' : 'slide'}
        onRequestClose={() => {
          if (!saving) setSheetVisible(false);
        }}
      >
        <KeyboardAvoidingView
          style={[
            styles.backdrop,
            isTablet ? styles.backdropTablet : styles.backdropPhone,
            { paddingTop: insets.top + spacing.md },
          ]}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable
            accessibilityElementsHidden
            importantForAccessibility="no"
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (!saving) setSheetVisible(false);
            }}
          />
          <View
            accessibilityViewIsModal
            style={[
              styles.sheet,
              isTablet ? styles.sheetTablet : styles.sheetPhone,
              !isTablet && { paddingBottom: Math.max(spacing.xl, insets.bottom + spacing.md) },
              isShortHeight && styles.sheetCompact,
            ]}
          >
            <AppText variant="title" tone="primary">
              {editingBarber ? 'Rename Barber' : 'Add Barber'}
            </AppText>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.sheetScroll}
            >
              <View style={styles.fieldHeader}>
                <AppText variant="label" tone="secondary" dense>
                  BARBER NAME
                </AppText>
                <AppText variant="caption" tone="secondary" tabular dense>
                  {nameInput.trim().length}/{BARBER_NAME_MAX_LENGTH}
                </AppText>
              </View>
              <TextInput
                value={nameInput}
                onChangeText={(t) => {
                  setNameInput(t);
                  if (formServerError) setFormServerError(null);
                }}
                placeholder="e.g. Barber 5"
                placeholderTextColor={colors.textDisabled}
                maxLength={BARBER_NAME_MAX_LENGTH}
                maxFontSizeMultiplier={1.4}
                autoCapitalize="words"
                editable={!saving}
                accessibilityLabel="Barber name"
                style={[styles.input, { minHeight: touchTarget }]}
              />

              <View style={styles.counterSection}>
                <AppText variant="label" tone="secondary" dense>
                  COUNTER NUMBER {editingBarber ? '(READ-ONLY)' : '(1–99)'}
                </AppText>
                <View style={styles.counterDisplay}>
                  <AppText variant="numeralMedium" tone="accent" tabular dense>
                    Counter {counterInput || '—'}
                  </AppText>
                </View>

                {!editingBarber ? (
                  <View style={styles.pad}>
                    {COUNTER_ROWS.map((row, idx) => (
                      <View key={idx} style={styles.padRow}>
                        {row.map((key) => {
                          const isBack = key === 'BACK';
                          return (
                            <Pressable
                              key={key}
                              accessibilityRole="button"
                              accessibilityLabel={isBack ? 'Backspace' : `Digit ${key}`}
                              disabled={saving}
                              onPress={() => handleCounterKey(key)}
                              style={({ pressed }) => [
                                styles.padKey,
                                {
                                  minHeight: isShortHeight
                                    ? 42
                                    : Math.max(46, touchTarget - 4),
                                },
                                pressed && styles.padKeyPressed,
                              ]}
                            >
                              {isBack ? (
                                <Ionicons
                                  name="backspace-outline"
                                  size={20}
                                  color={colors.textPrimary}
                                  accessibilityElementsHidden
                                  importantForAccessibility="no-hide-descendants"
                                />
                              ) : (
                                <AppText variant="numeralMedium" tone="primary" dense>
                                  {key}
                                </AppText>
                              )}
                            </Pressable>
                          );
                        })}
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>

              {formServerError || (!counterValidation.valid && !editingBarber) ? (
                <AppText variant="caption" tone="danger">
                  {formServerError ?? counterValidation.error}
                </AppText>
              ) : null}
            </ScrollView>

            <View style={styles.sheetFooter}>
              <Button
                title="Cancel"
                variant="secondary"
                disabled={saving}
                onPress={() => setSheetVisible(false)}
                style={styles.flex1}
              />
              <Button
                title={editingBarber ? 'Save' : 'Add Barber'}
                variant="primary"
                loading={saving}
                disabled={!canSave}
                onPress={() => {
                  void handleSaveSheet();
                }}
                style={styles.flex1}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <ConfirmSheet
        visible={Boolean(toggleTarget)}
        title={
          toggleTarget
            ? toggleTarget.isActive
              ? `Deactivate ${toggleTarget.name}?`
              : `Reactivate ${toggleTarget.name}?`
            : ''
        }
        message={
          toggleTarget?.isActive
            ? "This barber's devices will be signed out. Their past entries stay."
            : 'They will appear in the barber picker again.'
        }
        confirmLabel={toggleTarget?.isActive ? 'Deactivate' : 'Reactivate'}
        confirmVariant={toggleTarget?.isActive ? 'danger' : 'primary'}
        loading={updateMutation.isPending}
        onConfirm={() => {
          void handleToggleActive();
        }}
        onCancel={() => {
          if (!updateMutation.isPending) setToggleTarget(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
  },
  container: {
    flex: 1,
    width: '100%',
  },
  flex1: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.md,
  },
  headerTablet: {
    paddingHorizontal: spacing.xl,
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  emptyScroll: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  sheetCompact: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  inactiveCard: {
    opacity: 0.65,
  },
  barberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  barberInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
    minWidth: 160,
  },
  counterBadge: {
    backgroundColor: colors.accentTint,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  backdrop: {
    flex: 1,
    backgroundColor: colors.scrim,
  },
  backdropPhone: {
    justifyContent: 'flex-end',
  },
  backdropTablet: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    padding: spacing.xl,
    maxHeight: '90%',
    gap: spacing.md,
  },
  sheetPhone: {
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    borderBottomWidth: 0,
  },
  sheetTablet: {
    width: '100%',
    maxWidth: 480,
    borderRadius: radii.lg,
  },
  sheetScroll: {
    gap: spacing.md,
  },
  fieldHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  input: {
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    color: colors.textPrimary,
    fontSize: 16,
  },
  counterSection: {
    gap: spacing.sm,
  },
  counterDisplay: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  pad: {
    gap: spacing.xs,
  },
  padRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  padKey: {
    flex: 1,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  padKeyPressed: {
    borderColor: colors.accent,
  },
  sheetFooter: {
    flexDirection: 'row',
    gap: spacing.md,
  },
});


import { memo, useCallback, useMemo, useState } from 'react';
import {
  AccessibilityInfo,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import type { Service } from '@philsalon/shared';
import type { ServiceApiScope } from '@/api/endpoints';
import { ApiClientError, toUserErrorMessage } from '@/api/errors';
import {
  useAllServices,
  useArchiveService,
  useCreateService,
  useReorderServices,
  useRestoreService,
  useUpdateService,
} from '@/api/hooks';
import { resolveServiceIcon } from '@/constants/serviceIcons';
import { computeServicePatchDiff, moveServiceId } from '@/domain/services';
import { useLayout } from '@/hooks/useLayout';
import { useToastStore } from '@/session/toastStore';
import { colors, radii, spacing } from '@/theme';
import { hapticError, hapticSuccess, hapticTap } from '@/utils/haptics';
import { AppText } from './AppText';
import { Button } from './Button';
import { Card } from './Card';
import { ConfirmSheet } from './ConfirmSheet';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { ServiceFormSheet } from './ServiceFormSheet';
import { SkeletonList } from './SkeletonList';

interface ActiveServiceRowProps {
  service: Service;
  isFirst: boolean;
  isLast: boolean;
  touchTarget: number;
  onEdit: (s: Service) => void;
  onMove: (s: Service, dir: 'up' | 'down') => void;
  onArchive: (s: Service) => void;
}

const ActiveServiceRow = memo(function ActiveServiceRow({
  service,
  isFirst,
  isLast,
  touchTarget,
  onEdit,
  onMove,
  onArchive,
}: ActiveServiceRowProps) {
  const iconName = resolveServiceIcon(service.icon, service.name);

  return (
    <Card style={styles.rowCard}>
      <View style={styles.rowMain}>
        <View
          style={styles.iconCircle}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <MaterialCommunityIcons name={iconName} size={22} color={colors.accent} />
        </View>
        <AppText variant="heading" tone="primary" numberOfLines={2} style={styles.rowName}>
          {service.name}
        </AppText>
      </View>

      <View style={styles.actionsRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit ${service.name}`}
          onPress={() => {
            hapticTap();
            onEdit(service);
          }}
          style={({ pressed }) => [
            styles.iconActionBtn,
            { minWidth: touchTarget, minHeight: touchTarget },
            pressed && styles.actionPressed,
          ]}
        >
          <Ionicons
            name="create-outline"
            size={20}
            color={colors.textPrimary}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Move ${service.name} up`}
          accessibilityState={{ disabled: isFirst }}
          disabled={isFirst}
          onPress={() => onMove(service, 'up')}
          style={({ pressed }) => [
            styles.iconActionBtn,
            { minWidth: touchTarget, minHeight: touchTarget },
            isFirst && styles.actionDisabled,
            pressed && !isFirst && styles.actionPressed,
          ]}
        >
          <Ionicons
            name="arrow-up"
            size={20}
            color={isFirst ? colors.textDisabled : colors.textPrimary}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Move ${service.name} down`}
          accessibilityState={{ disabled: isLast }}
          disabled={isLast}
          onPress={() => onMove(service, 'down')}
          style={({ pressed }) => [
            styles.iconActionBtn,
            { minWidth: touchTarget, minHeight: touchTarget },
            isLast && styles.actionDisabled,
            pressed && !isLast && styles.actionPressed,
          ]}
        >
          <Ionicons
            name="arrow-down"
            size={20}
            color={isLast ? colors.textDisabled : colors.textPrimary}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Archive ${service.name}`}
          onPress={() => {
            hapticTap();
            onArchive(service);
          }}
          style={({ pressed }) => [
            styles.iconActionBtn,
            { minWidth: touchTarget, minHeight: touchTarget },
            pressed && styles.actionDangerPressed,
          ]}
        >
          <Ionicons
            name="archive-outline"
            size={20}
            color={colors.danger}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
        </Pressable>
      </View>
    </Card>
  );
});

export interface ServicesManagerProps {
  scope: ServiceApiScope;
  showHeader?: boolean;
}

export function ServicesManager({ scope, showHeader = true }: ServicesManagerProps) {
  const { contentMaxWidth, isTablet, touchTarget } = useLayout();
  const showToast = useToastStore((s) => s.show);

  const servicesQuery = useAllServices(scope);
  const createMutation = useCreateService(scope);
  const updateMutation = useUpdateService(scope);
  const reorderMutation = useReorderServices(scope);
  const archiveMutation = useArchiveService(scope);
  const restoreMutation = useRestoreService(scope);

  const [formVisible, setFormVisible] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [formServerError, setFormServerError] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Service | null>(null);
  const [archivedExpanded, setArchivedExpanded] = useState(false);

  const allServices = useMemo(() => servicesQuery.data ?? [], [servicesQuery.data]);
  const activeServices = useMemo(
    () => allServices.filter((s) => s.isActive),
    [allServices],
  );
  const archivedServices = useMemo(
    () => allServices.filter((s) => !s.isActive),
    [allServices],
  );

  const openAddSheet = () => {
    setEditingService(null);
    setFormServerError(null);
    setFormVisible(true);
  };

  const openEditSheet = useCallback((service: Service) => {
    setEditingService(service);
    setFormServerError(null);
    setFormVisible(true);
  }, []);

  const handleSaveService = async (values: { name: string; icon: string }) => {
    setFormServerError(null);

    try {
      if (editingService) {
        const diff = computeServicePatchDiff(editingService, values);
        if (!diff.hasChanges) {
          setFormVisible(false);
          return;
        }
        await updateMutation.mutateAsync({
          id: editingService.id,
          patch: diff.patch,
        });
        hapticSuccess();
        setFormVisible(false);
        showToast('Service updated', 'success');
      } else {
        await createMutation.mutateAsync(values);
        hapticSuccess();
        setFormVisible(false);
        showToast('Service added', 'success');
      }
    } catch (err) {
      hapticError();
      if (err instanceof ApiClientError) {
        if (err.kind === 'unauthorized') {
          setFormVisible(false);
          return;
        }
        if (err.status === 409) {
          setFormServerError('A service with this name already exists');
          return;
        }
      }
      setFormServerError(toUserErrorMessage(err, 'Could not save service. Please retry.'));
    }
  };

  const handleMove = useCallback(
    async (service: Service, direction: 'up' | 'down') => {
      if (reorderMutation.isPending) return;
      const currentIds = activeServices.map((s) => s.id);
      const nextIds = moveServiceId(currentIds, service.id, direction);
      if (nextIds.every((id, idx) => id === currentIds[idx])) return;

      hapticTap();
      const newPos = nextIds.indexOf(service.id) + 1;

      try {
        await reorderMutation.mutateAsync(nextIds);
        AccessibilityInfo.announceForAccessibility(
          `${service.name} moved to position ${newPos} of ${nextIds.length}`,
        );
      } catch (err) {
        hapticError();
        if (err instanceof ApiClientError && err.kind === 'unauthorized') return;
        showToast('Could not reorder services. Changes reverted.', 'error');
      }
    },
    [activeServices, reorderMutation, showToast],
  );

  const handleConfirmArchive = async () => {
    if (!archiveTarget || archiveMutation.isPending) return;
    const target = archiveTarget;

    try {
      await archiveMutation.mutateAsync(target.id);
      hapticSuccess();
      setArchiveTarget(null);
      showToast(`${target.name} archived`, 'info');
    } catch (err) {
      hapticError();
      setArchiveTarget(null);
      if (err instanceof ApiClientError) {
        if (err.kind === 'unauthorized') return;
        if (err.status === 409) {
          showToast('Keep at least one active service', 'error');
          return;
        }
      }
      showToast(toUserErrorMessage(err, 'Could not archive service. Please retry.'), 'error');
    }
  };

  const handleRestore = async (service: Service) => {
    if (restoreMutation.isPending) return;
    try {
      await restoreMutation.mutateAsync(service.id);
      hapticSuccess();
      showToast(`${service.name} restored`, 'success');
    } catch (err) {
      hapticError();
      if (err instanceof ApiClientError && err.kind === 'unauthorized') return;
      showToast(toUserErrorMessage(err, 'Could not restore service.'), 'error');
    }
  };

  const formSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <View style={styles.root}>
      <View style={[styles.container, { maxWidth: contentMaxWidth }]}>
        {showHeader ? (
          <View style={[styles.headerRow, isTablet && styles.headerRowTablet]}>
            <View style={styles.headerTitleCol}>
              <AppText variant="title" tone="primary">
                Services
              </AppText>
              <AppText variant="caption" dense tone="secondary">
                {activeServices.length} active
              </AppText>
            </View>
            <Button
              title="Add service"
              variant="primary"
              onPress={openAddSheet}
              accessibilityLabel="Add service"
            />
          </View>
        ) : (
          <View style={[styles.headerRow, isTablet && styles.headerRowTablet]}>
            <AppText variant="caption" dense tone="secondary">
              {activeServices.length} active services
            </AppText>
            <Button
              title="Add service"
              variant="primary"
              onPress={openAddSheet}
              accessibilityLabel="Add service"
            />
          </View>
        )}

        {servicesQuery.isPending ? (
          <SkeletonList rows={5} label="Loading services" />
        ) : servicesQuery.isError ? (
          <ErrorState
            title="Could not load services"
            message={toUserErrorMessage(
              servicesQuery.error,
              'Network error. Pull down or tap retry.',
            )}
            onRetry={() => {
              void servicesQuery.refetch();
            }}
          />
        ) : (
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              isTablet && styles.scrollContentTablet,
            ]}
            refreshControl={
              <RefreshControl
                refreshing={servicesQuery.isRefetching}
                onRefresh={() => {
                  void servicesQuery.refetch();
                }}
                tintColor={colors.accent}
                colors={[colors.accent]}
              />
            }
          >
            {activeServices.length === 0 ? (
              <EmptyState
                icon="cut-outline"
                title="No active services"
                hint="Add a service or restore one from Archived below."
                actionLabel="Add service"
                onAction={openAddSheet}
              />
            ) : (
              <View style={styles.list}>
                {activeServices.map((service, index) => (
                  <ActiveServiceRow
                    key={service.id}
                    service={service}
                    isFirst={index === 0}
                    isLast={index === activeServices.length - 1}
                    touchTarget={touchTarget}
                    onEdit={openEditSheet}
                    onMove={(s, d) => {
                      void handleMove(s, d);
                    }}
                    onArchive={setArchiveTarget}
                  />
                ))}
              </View>
            )}

            <View style={styles.archivedSection}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Archived services, ${archivedServices.length}`}
                accessibilityState={{ expanded: archivedExpanded }}
                onPress={() => {
                  hapticTap();
                  setArchivedExpanded((prev) => !prev);
                }}
                style={({ pressed }) => [
                  styles.archivedHeader,
                  { minHeight: touchTarget },
                  pressed && styles.actionPressed,
                ]}
              >
                <AppText variant="label" dense tone="secondary">
                  ARCHIVED ({archivedServices.length})
                </AppText>
                <Ionicons
                  name={archivedExpanded ? 'chevron-up' : 'chevron-down'}
                  size={20}
                  color={colors.textSecondary}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                />
              </Pressable>

              {archivedExpanded ? (
                archivedServices.length === 0 ? (
                  <Card style={styles.emptyCard}>
                    <EmptyState
                      icon="archive-outline"
                      title="No archived services"
                      hint="Archived services can be restored here at any time."
                    />
                  </Card>
                ) : (
                  <View style={styles.list}>
                    {archivedServices.map((service) => {
                      const iconName = resolveServiceIcon(service.icon, service.name);
                      return (
                        <Card key={service.id} style={styles.archivedCard}>
                          <View style={styles.archivedRow}>
                            <View style={styles.rowMain}>
                              <View
                                style={styles.iconCircleMuted}
                                accessibilityElementsHidden
                                importantForAccessibility="no-hide-descendants"
                              >
                                <MaterialCommunityIcons
                                  name={iconName}
                                  size={20}
                                  color={colors.textDisabled}
                                />
                              </View>
                              <AppText
                                variant="body"
                                tone="secondary"
                                numberOfLines={2}
                                style={styles.rowName}
                              >
                                {service.name}
                              </AppText>
                            </View>
                            <Button
                              title="Restore"
                              variant="secondary"
                              loading={restoreMutation.isPending}
                              onPress={() => {
                                void handleRestore(service);
                              }}
                              accessibilityLabel={`Restore ${service.name}`}
                            />
                          </View>
                        </Card>
                      );
                    })}
                  </View>
                )
              ) : null}
            </View>
          </ScrollView>
        )}
      </View>

      <ServiceFormSheet
        visible={formVisible}
        editingService={editingService}
        activeServices={activeServices}
        saving={formSaving}
        serverError={formServerError}
        onClearServerError={() => setFormServerError(null)}
        onSubmit={(values) => {
          void handleSaveService(values);
        }}
        onClose={() => {
          if (!formSaving) setFormVisible(false);
        }}
      />

      <ConfirmSheet
        visible={Boolean(archiveTarget)}
        title={archiveTarget ? `Archive ${archiveTarget.name}?` : ''}
        message="It will disappear from New Entry. Past entries keep it, and you can restore it later."
        confirmLabel="Archive"
        confirmVariant="danger"
        loading={archiveMutation.isPending}
        onConfirm={() => {
          void handleConfirmArchive();
        }}
        onCancel={() => {
          if (!archiveMutation.isPending) setArchiveTarget(null);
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerRowTablet: {
    paddingHorizontal: spacing.xl,
  },
  headerTitleCol: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  scrollContentTablet: {
    paddingHorizontal: spacing.xl,
  },
  list: {
    gap: spacing.md,
  },
  rowCard: {
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  rowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
    minWidth: 190,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: radii.md,
    backgroundColor: colors.accentTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleMuted: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowName: {
    flex: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginLeft: 'auto',
    gap: spacing.xs,
  },
  iconActionBtn: {
    borderRadius: radii.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPressed: {
    borderColor: colors.accent,
  },
  actionDangerPressed: {
    borderColor: colors.danger,
  },
  actionDisabled: {
    opacity: 0.35,
  },
  archivedSection: {
    marginTop: spacing.xl,
    gap: spacing.md,
  },
  archivedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  archivedCard: {
    padding: spacing.md,
  },
  archivedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  emptyCard: {
    paddingVertical: spacing.sm,
  },
});

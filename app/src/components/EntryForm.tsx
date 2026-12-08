import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { PaymentMethod } from '@philsalon/shared';
import type { KeypadKey } from '@/domain/keypad';
import { useLayout } from '@/hooks/useLayout';
import { colors, radii, spacing } from '@/theme';
import { AppText } from './AppText';
import { Button } from './Button';
import { MoneyKeypadPanel, type ActiveMoneyField } from './MoneyKeypadPanel';
import { PaymentSelector } from './PaymentSelector';
import { ServiceGrid, type ServiceTileItem } from './ServiceGrid';

export interface EntryFormProps {
  services: ServiceTileItem[];
  selectedServiceIds: number[];
  onToggleService: (id: number) => void;
  paymentMethod: PaymentMethod | null;
  onSelectPaymentMethod: (method: PaymentMethod) => void;
  amount: string;
  tip: string;
  onKeypadPress: (field: ActiveMoneyField, key: KeypadKey) => void;
  saveLabel: string;
  saveDisabled: boolean;
  saving: boolean;
  onSave: () => void;
  errorMessage?: string | null;
  onRetry?: () => void;
  noticeMessage?: string | null;
  headerMeta?: string | null;
  voidButtonLabel?: string;
  voiding?: boolean;
  onVoidPress?: () => void;
}

export function EntryForm({
  services,
  selectedServiceIds,
  onToggleService,
  paymentMethod,
  onSelectPaymentMethod,
  amount,
  tip,
  onKeypadPress,
  saveLabel,
  saveDisabled,
  saving,
  onSave,
  errorMessage,
  onRetry,
  noticeMessage,
  headerMeta,
  voidButtonLabel,
  voiding = false,
  onVoidPress,
}: EntryFormProps) {
  const { isTablet, isLandscape, isShortHeight, contentMaxWidth } = useLayout();
  const twoPane = isTablet || isLandscape;
  const [activeField, setActiveField] = useState<ActiveMoneyField>('amount');
  const busy = saving || voiding;

  const handleKeyPress = useCallback(
    (key: KeypadKey) => {
      onKeypadPress(activeField, key);
    },
    [onKeypadPress, activeField],
  );

  const errorBanner = errorMessage ? (
    <View style={styles.errorBanner} accessibilityRole="alert">
      <AppText variant="caption" tone="danger" style={styles.errorBannerText}>
        {errorMessage}
      </AppText>
      {onRetry ? (
        <Button
          title="Retry"
          variant="secondary"
          onPress={onRetry}
          disabled={busy}
          style={styles.retryBtn}
        />
      ) : null}
    </View>
  ) : null;

  const noticeBanner = noticeMessage ? (
    <View style={styles.noticeBanner}>
      <AppText variant="caption" tone="accent">
        {noticeMessage}
      </AppText>
    </View>
  ) : null;

  const metaBanner = headerMeta ? (
    <AppText variant="caption" tone="secondary" style={styles.metaText}>
      {headerMeta}
    </AppText>
  ) : null;

  const saveFooter = (
    <View style={[styles.footer, isShortHeight && styles.footerCompact]}>
      <View style={styles.footerButtons}>
        {voidButtonLabel && onVoidPress ? (
          <Button
            title={voidButtonLabel}
            variant="danger"
            onPress={onVoidPress}
            loading={voiding}
            disabled={saving}
            style={styles.voidBtn}
          />
        ) : null}
        <Button
          title={saveLabel}
          variant="primary"
          onPress={onSave}
          loading={saving}
          disabled={saveDisabled || busy}
          style={styles.saveBtn}
        />
      </View>
    </View>
  );

  if (twoPane) {
    return (
      <View style={[styles.twoPaneRoot, { maxWidth: contentMaxWidth }]}>
        <View style={styles.leftPane}>
          <ScrollView
            contentContainerStyle={styles.paneScroll}
            showsVerticalScrollIndicator={false}
          >
            {metaBanner}
            {noticeBanner}
            <AppText variant="label" tone="secondary" style={styles.sectionLabel}>
              SERVICES ({selectedServiceIds.length} SELECTED)
            </AppText>
            <ServiceGrid
              services={services}
              selectedIds={selectedServiceIds}
              onToggle={onToggleService}
              disabled={busy}
              twoPaneMode
            />
          </ScrollView>
        </View>

        <View style={styles.rightPane}>
          <ScrollView
            contentContainerStyle={styles.paneScroll}
            showsVerticalScrollIndicator={false}
          >
            {errorBanner}
            <AppText variant="label" tone="secondary" style={styles.sectionLabel}>
              PAYMENT METHOD
            </AppText>
            <PaymentSelector
              value={paymentMethod}
              onChange={onSelectPaymentMethod}
              disabled={busy}
            />

            <View style={styles.amountSection}>
              <MoneyKeypadPanel
                amount={amount}
                tip={tip}
                activeField={activeField}
                onSelectField={setActiveField}
                onKeyPress={handleKeyPress}
                disabled={busy}
              />
            </View>
          </ScrollView>

          {saveFooter}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.phoneRoot}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.phoneScroll}
        showsVerticalScrollIndicator={false}
      >
        {metaBanner}
        {noticeBanner}
        {errorBanner}

        <AppText variant="label" tone="secondary" style={styles.sectionLabel}>
          SERVICES ({selectedServiceIds.length} SELECTED)
        </AppText>
        <ServiceGrid
          services={services}
          selectedIds={selectedServiceIds}
          onToggle={onToggleService}
          disabled={busy}
        />

        <View style={styles.sectionGap}>
          <AppText variant="label" tone="secondary" style={styles.sectionLabel}>
            PAYMENT METHOD
          </AppText>
          <PaymentSelector
            value={paymentMethod}
            onChange={onSelectPaymentMethod}
            disabled={busy}
          />
        </View>

        <View style={styles.sectionGap}>
          <MoneyKeypadPanel
            amount={amount}
            tip={tip}
            activeField={activeField}
            onSelectField={setActiveField}
            onKeyPress={handleKeyPress}
            disabled={busy}
          />
        </View>
      </ScrollView>

      {saveFooter}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  phoneRoot: {
    flex: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  phoneScroll: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  twoPaneRoot: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
  },
  leftPane: {
    flex: 1.15,
  },
  rightPane: {
    flex: 1,
    justifyContent: 'space-between',
  },
  paneScroll: {
    paddingBottom: spacing.lg,
  },
  sectionLabel: {
    letterSpacing: 0.7,
    marginBottom: spacing.sm,
  },
  sectionGap: {
    marginTop: spacing.lg,
  },
  amountSection: {
    marginTop: spacing.lg,
  },
  metaText: {
    marginBottom: spacing.sm,
  },
  noticeBanner: {
    backgroundColor: colors.accentTint,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    backgroundColor: colors.dangerTint,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  errorBannerText: {
    flex: 1,
  },
  retryBtn: {
    minWidth: 88,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  footerCompact: {
    paddingVertical: spacing.sm,
  },
  footerButtons: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  voidBtn: {
    flex: 0.85,
  },
  saveBtn: {
    flex: 1.4,
  },
});

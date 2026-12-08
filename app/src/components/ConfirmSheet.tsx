import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLayout } from '@/hooks/useLayout';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors, radii, spacing } from '@/theme';
import { hapticWarning } from '@/utils/haptics';
import { AppText } from './AppText';
import { Button, type ButtonVariant } from './Button';

export interface ConfirmSheetProps {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  confirmVariant?: ButtonVariant;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}

export function ConfirmSheet({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  confirmVariant = 'primary',
  loading = false,
  onConfirm,
  onCancel,
  children,
}: ConfirmSheetProps) {
  const { isTablet } = useLayout();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();

  const handleConfirm = () => {
    if (confirmVariant === 'danger') {
      hapticWarning();
    }
    onConfirm();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : isTablet ? 'fade' : 'slide'}
      onRequestClose={() => {
        if (!loading) onCancel();
      }}
    >
      <View style={[styles.backdrop, isTablet ? styles.backdropTablet : styles.backdropPhone]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel="Close dialog"
          onPress={() => {
            if (!loading) onCancel();
          }}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            isTablet
              ? styles.sheetTablet
              : [styles.sheetPhone, { paddingBottom: Math.max(spacing.xl, insets.bottom + spacing.md) }],
          ]}
        >
          <AppText variant="title" tone="primary">
            {title}
          </AppText>
          {message ? (
            <AppText variant="body" tone="secondary" style={styles.message}>
              {message}
            </AppText>
          ) : null}
          {children ? <View style={styles.body}>{children}</View> : null}
          <View style={styles.actions}>
            <Button
              title={cancelLabel}
              variant="secondary"
              onPress={onCancel}
              disabled={loading}
              style={styles.actionBtn}
            />
            <Button
              title={confirmLabel}
              variant={confirmVariant}
              onPress={handleConfirm}
              loading={loading}
              style={styles.actionBtn}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
  },
  sheetPhone: {
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    borderBottomWidth: 0,
  },
  sheetTablet: {
    width: '100%',
    maxWidth: 460,
    borderRadius: radii.lg,
  },
  message: {
    marginTop: spacing.sm,
  },
  body: {
    marginTop: spacing.lg,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  actionBtn: {
    flex: 1,
  },
});

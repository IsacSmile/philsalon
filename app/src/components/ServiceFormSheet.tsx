import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import type { Service } from '@philsalon/shared';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  DEFAULT_SERVICE_ICON_KEY,
  SERVICE_ICON_OPTIONS,
} from '@/constants/serviceIcons';
import {
  SERVICE_NAME_MAX_LENGTH,
  computeServicePatchDiff,
  validateServiceName,
} from '@/domain/services';
import { useLayout } from '@/hooks/useLayout';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors, radii, spacing } from '@/theme';
import { hapticSelect } from '@/utils/haptics';
import { AppText } from './AppText';
import { Button } from './Button';

export interface ServiceFormSheetProps {
  visible: boolean;
  editingService: Service | null;
  activeServices: Service[];
  saving: boolean;
  serverError: string | null;
  onClearServerError: () => void;
  onSubmit: (values: { name: string; icon: string }) => void;
  onClose: () => void;
}

export function ServiceFormSheet({
  visible,
  editingService,
  activeServices,
  saving,
  serverError,
  onClearServerError,
  onSubmit,
  onClose,
}: ServiceFormSheetProps) {
  const { isTablet, isShortHeight, touchTarget } = useLayout();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();

  const [name, setName] = useState('');
  const [icon, setIcon] = useState(DEFAULT_SERVICE_ICON_KEY);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingService) {
      setName(editingService.name);
      setIcon(editingService.icon);
    } else {
      setName('');
      setIcon(DEFAULT_SERVICE_ICON_KEY);
    }
    setTouched(false);
  }, [visible, editingService]);

  const nameValidation = useMemo(
    () => validateServiceName(name, activeServices, editingService?.id),
    [name, activeServices, editingService?.id],
  );

  const editDiff = useMemo(() => {
    if (!editingService) return { hasChanges: true, patch: {} };
    return computeServicePatchDiff(editingService, { name, icon });
  }, [editingService, name, icon]);

  const canSubmit = nameValidation.valid && editDiff.hasChanges && !saving;

  const displayedError =
    serverError ??
    (touched && !nameValidation.valid ? nameValidation.error : null);

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : isTablet ? 'fade' : 'slide'}
      onRequestClose={() => {
        if (!saving) onClose();
      }}
    >
      <KeyboardAvoidingView
        style={[
          styles.backdrop,
          isTablet ? styles.backdropTablet : styles.backdropPhone,
          { paddingTop: insets.top + spacing.sm },
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel="Close service form"
          onPress={() => {
            if (!saving) onClose();
          }}
        />

        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            isTablet ? styles.sheetTablet : styles.sheetPhone,
            isShortHeight && styles.sheetCompact,
          ]}
        >
          <View style={styles.sheetHeader}>
            <AppText variant="title" tone="primary">
              {editingService ? 'Edit Service' : 'Add Service'}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              disabled={saving}
              onPress={onClose}
              style={[styles.closeBtn, { minWidth: touchTarget, minHeight: touchTarget }]}
            >
              <Ionicons
                name="close"
                size={22}
                color={colors.textSecondary}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            <View style={styles.fieldHeader}>
              <AppText variant="label" tone="secondary">
                SERVICE NAME
              </AppText>
              <AppText variant="caption" tone="secondary" tabular>
                {name.trim().length}/{SERVICE_NAME_MAX_LENGTH}
              </AppText>
            </View>

            <TextInput
              value={name}
              onChangeText={(text) => {
                setName(text);
                setTouched(true);
                if (serverError) onClearServerError();
              }}
              placeholder="e.g. Beard Sculpting"
              placeholderTextColor={colors.textDisabled}
              autoCapitalize="words"
              maxLength={SERVICE_NAME_MAX_LENGTH}
              maxFontSizeMultiplier={1.4}
              editable={!saving}
              accessibilityLabel="Service name"
              returnKeyType="done"
              style={[styles.input, { minHeight: touchTarget }]}
            />

            {displayedError ? (
              <AppText variant="caption" tone="danger" style={styles.errorText}>
                {displayedError}
              </AppText>
            ) : null}

            <AppText variant="label" tone="secondary" style={styles.iconHeading}>
              ICON
            </AppText>

            <View style={styles.iconGrid}>
              {SERVICE_ICON_OPTIONS.map((opt) => {
                const selected = icon === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    accessibilityRole="radio"
                    accessibilityLabel={`${opt.label} icon`}
                    accessibilityState={{ selected, disabled: saving }}
                    disabled={saving}
                    onPress={() => {
                      hapticSelect();
                      setIcon(opt.key);
                      if (serverError) onClearServerError();
                    }}
                    style={({ pressed }) => [
                      styles.iconTile,
                      { minHeight: isTablet ? 74 : 66 },
                      selected && styles.iconTileSelected,
                      pressed && !saving && styles.iconTilePressed,
                    ]}
                  >
                    {selected ? (
                      <View
                        style={styles.iconCheck}
                        accessibilityElementsHidden
                        importantForAccessibility="no-hide-descendants"
                      >
                        <Ionicons name="checkmark-circle" size={14} color={colors.accent} />
                      </View>
                    ) : null}
                    <MaterialCommunityIcons
                      name={opt.icon}
                      size={22}
                      color={selected ? colors.accent : colors.textPrimary}
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                    />
                    <AppText
                      variant="caption"
                      dense
                      tone={selected ? 'accent' : 'secondary'}
                      numberOfLines={1}
                      style={styles.iconLabel}
                    >
                      {opt.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <View
            style={[
              styles.footer,
              {
                paddingBottom: Math.max(
                  isShortHeight ? spacing.sm : spacing.lg,
                  insets.bottom + spacing.sm,
                ),
              },
            ]}
          >
            <Button
              title="Cancel"
              variant="secondary"
              onPress={onClose}
              disabled={saving}
              style={styles.footerBtn}
            />
            <Button
              title={editingService ? 'Save Changes' : 'Add Service'}
              variant="primary"
              onPress={() => onSubmit({ name: nameValidation.trimmed, icon })}
              loading={saving}
              disabled={!canSubmit}
              style={styles.footerBtn}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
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
    maxHeight: '88%',
  },
  sheetPhone: {
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    borderBottomWidth: 0,
  },
  sheetTablet: {
    width: '100%',
    maxWidth: 500,
    borderRadius: radii.lg,
  },
  sheetCompact: {
    maxHeight: '96%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.xl,
    paddingRight: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  closeBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
  },
  scrollBody: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
  },
  fieldHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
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
  errorText: {
    marginTop: spacing.xs,
  },
  iconHeading: {
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  iconTile: {
    width: '23%',
    minWidth: 68,
    flexGrow: 1,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    gap: 4,
  },
  iconTileSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentTint,
  },
  iconTilePressed: {
    opacity: 0.85,
  },
  iconCheck: {
    position: 'absolute',
    top: 4,
    right: 4,
  },
  iconLabel: {
    fontSize: 11,
    lineHeight: 14,
  },
  footer: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerBtn: {
    flex: 1,
  },
});


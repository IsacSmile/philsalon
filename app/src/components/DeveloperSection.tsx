import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, spacing } from '@/theme';
import { hapticTap } from '@/utils/haptics';
import { AppText } from './AppText';
import { Card } from './Card';

export const DEVELOPER_CREDIT = 'Engineered by Faiz.I';
export const DEVELOPER_INSTAGRAM_URL = 'https://www.instagram.com/faiz_imam__/';
export const DEVELOPER_GITHUB_URL = 'https://github.com/IsacSmile/philsalon';

export interface DeveloperSectionProps {
  variant?: 'card' | 'footer';
}

export function DeveloperSection({ variant = 'card' }: DeveloperSectionProps) {
  const openExternal = (url: string) => {
    hapticTap();
    void Linking.openURL(url);
  };

  if (variant === 'footer') {
    return (
      <View style={styles.footer}>
        <AppText variant="caption" dense tone="secondary" style={styles.footerCredit}>
          {DEVELOPER_CREDIT}
        </AppText>
        <View style={styles.linksRow}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Developer Instagram profile"
            onPress={() => openExternal(DEVELOPER_INSTAGRAM_URL)}
            hitSlop={6}
            style={({ pressed }) => [styles.footerPill, pressed && styles.pillPressed]}
          >
            <Ionicons
              name="logo-instagram"
              size={15}
              color={colors.textPrimary}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
            <AppText variant="caption" dense tone="primary" style={styles.pillLabel}>
              Instagram
            </AppText>
          </Pressable>

          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Philsalon GitHub repository"
            onPress={() => openExternal(DEVELOPER_GITHUB_URL)}
            hitSlop={6}
            style={({ pressed }) => [styles.footerPill, pressed && styles.pillPressed]}
          >
            <Ionicons
              name="logo-github"
              size={15}
              color={colors.textPrimary}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
            <AppText variant="caption" dense tone="primary" style={styles.pillLabel}>
              GitHub
            </AppText>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <Card style={styles.card}>
      <AppText variant="heading" tone="primary">
        Developer
      </AppText>
      <AppText variant="body" tone="secondary">
        {DEVELOPER_CREDIT}
      </AppText>

      <View style={styles.cardLinks}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Open developer Instagram profile"
          onPress={() => openExternal(DEVELOPER_INSTAGRAM_URL)}
          style={({ pressed }) => [styles.cardLinkBtn, pressed && styles.pillPressed]}
        >
          <Ionicons
            name="logo-instagram"
            size={20}
            color={colors.accent}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
          <View style={styles.linkTextCol}>
            <AppText variant="label" tone="primary">
              Instagram
            </AppText>
            <AppText variant="caption" tone="secondary" numberOfLines={1}>
              @faiz_imam__
            </AppText>
          </View>
          <Ionicons
            name="open-outline"
            size={18}
            color={colors.textSecondary}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
        </Pressable>

        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Open Philsalon GitHub repository"
          onPress={() => openExternal(DEVELOPER_GITHUB_URL)}
          style={({ pressed }) => [styles.cardLinkBtn, pressed && styles.pillPressed]}
        >
          <Ionicons
            name="logo-github"
            size={20}
            color={colors.textPrimary}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
          <View style={styles.linkTextCol}>
            <AppText variant="label" tone="primary">
              GitHub Repository
            </AppText>
            <AppText variant="caption" tone="secondary" numberOfLines={1}>
              IsacSmile/philsalon
            </AppText>
          </View>
          <Ionicons
            name="open-outline"
            size={18}
            color={colors.textSecondary}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
        </Pressable>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  footer: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingTop: spacing.xs,
  },
  footerCredit: {
    fontWeight: '600',
  },
  linksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  footerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  pillLabel: {
    fontWeight: '600',
  },
  pillPressed: {
    borderColor: colors.accent,
    backgroundColor: colors.accentTint,
  },
  card: {
    gap: spacing.sm,
  },
  cardLinks: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  cardLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    minHeight: 52,
  },
  linkTextCol: {
    flex: 1,
    gap: 1,
  },
});


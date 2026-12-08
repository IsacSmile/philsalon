import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  buildCalendarCells,
  canGoNextMonth,
  formatMonthTitle,
  parseYearMonthFromDate,
  stepMonth,
} from '@/domain/calendar';
import { useLayout } from '@/hooks/useLayout';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors, radii, spacing } from '@/theme';
import { hapticSelect, hapticTap } from '@/utils/haptics';
import { AppText } from './AppText';
import { Button } from './Button';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface CalendarPickerModalProps {
  visible: boolean;
  selectedDate: string | null;
  todayDubai: string;
  title?: string;
  onSelect: (date: string) => void;
  onClose: () => void;
}

export function CalendarPickerModal({
  visible,
  selectedDate,
  todayDubai,
  title = 'Select Date',
  onSelect,
  onClose,
}: CalendarPickerModalProps) {
  const { isTablet, touchTarget } = useLayout();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const initialDate = selectedDate ?? todayDubai;
  const [{ year, month }, setViewMonth] = useState(() =>
    parseYearMonthFromDate(initialDate),
  );

  useEffect(() => {
    if (visible) {
      setViewMonth(parseYearMonthFromDate(selectedDate ?? todayDubai));
    }
  }, [visible, selectedDate, todayDubai]);

  const cells = useMemo(
    () => buildCalendarCells(year, month, todayDubai),
    [year, month, todayDubai],
  );
  const nextAllowed = canGoNextMonth(year, month, todayDubai);

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'fade'}
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.backdrop,
          {
            paddingTop: Math.max(spacing.md, insets.top),
            paddingBottom: Math.max(spacing.md, insets.bottom),
          },
        ]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel="Close calendar"
          onPress={onClose}
        />
        <View
          accessibilityViewIsModal
          style={[styles.dialog, isTablet && styles.dialogTablet]}
        >
          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={styles.topRow}>
              <AppText variant="heading" tone="primary">
                {title}
              </AppText>
              <Button title="Close" variant="ghost" onPress={onClose} />
            </View>

            <View style={styles.monthBar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                onPress={() => {
                  hapticTap();
                  setViewMonth((prev) => stepMonth(prev.year, prev.month, -1));
                }}
                style={[styles.monthBtn, { minWidth: touchTarget, minHeight: touchTarget }]}
              >
                <Ionicons
                  name="chevron-back"
                  size={20}
                  color={colors.textPrimary}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                />
              </Pressable>

              <AppText variant="heading" tone="primary">
                {formatMonthTitle(year, month)}
              </AppText>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next month"
                disabled={!nextAllowed}
                onPress={() => {
                  hapticTap();
                  setViewMonth((prev) => stepMonth(prev.year, prev.month, 1));
                }}
                style={[
                  styles.monthBtn,
                  { minWidth: touchTarget, minHeight: touchTarget },
                  !nextAllowed && styles.disabledBtn,
                ]}
              >
                <Ionicons
                  name="chevron-forward"
                  size={20}
                  color={nextAllowed ? colors.textPrimary : colors.textDisabled}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                />
              </Pressable>
            </View>

            <View style={styles.weekdaysRow}>
              {WEEKDAYS.map((wd) => (
                <View key={wd} style={styles.weekdayCell}>
                  <AppText variant="caption" tone="secondary" dense>
                    {wd}
                  </AppText>
                </View>
              ))}
            </View>

            <View style={styles.grid}>
              {cells.map((cell, idx) => {
                if (!cell.date || cell.day === null) {
                  return <View key={`empty-${idx}`} style={styles.dayCellWrap} />;
                }
                const isSelected = cell.date === selectedDate;
                const isToday = cell.date === todayDubai;
                return (
                  <View key={cell.date} style={styles.dayCellWrap}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={cell.date}
                      accessibilityState={{ selected: isSelected, disabled: cell.disabled }}
                      disabled={cell.disabled}
                      onPress={() => {
                        hapticSelect();
                        onSelect(cell.date!);
                        onClose();
                      }}
                      style={[
                        styles.dayCell,
                        { minHeight: Math.max(44, touchTarget - 4) },
                        isToday && !isSelected && styles.todayCell,
                        isSelected && styles.selectedCell,
                        cell.disabled && styles.disabledBtn,
                      ]}
                    >
                      <AppText
                        variant="label"
                        dense
                        tone={
                          cell.disabled
                            ? 'disabled'
                            : isSelected
                              ? 'inverse'
                              : isToday
                                ? 'accent'
                                : 'primary'
                        }
                        tabular
                      >
                        {cell.day}
                      </AppText>
                    </Pressable>
                  </View>
                );
              })}
            </View>

            <Button
              title="Jump to Today"
              variant="secondary"
              onPress={() => {
                onSelect(todayDubai);
                onClose();
              }}
              style={styles.todayJumpBtn}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.scrim,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  dialog: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '92%',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.lg,
    gap: spacing.md,
  },
  dialogTablet: {
    maxWidth: 480,
    padding: spacing.xl,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthBtn: {
    borderRadius: radii.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledBtn: {
    opacity: 0.35,
  },
  weekdaysRow: {
    flexDirection: 'row',
  },
  weekdayCell: {
    width: '14.28%',
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellWrap: {
    width: '14.28%',
    padding: 2,
  },
  dayCell: {
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayCell: {
    borderWidth: 1,
    borderColor: colors.accent,
  },
  selectedCell: {
    backgroundColor: colors.accent,
  },
  todayJumpBtn: {
    marginTop: spacing.xs,
  },
});


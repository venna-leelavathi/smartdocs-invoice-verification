import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../theme';
import type { ReviewStatus } from '../types';

interface StatusConfig {
  label: string;
  bg: string;
  color: string;
  border: string;
}

const STATUS_MAP: Record<ReviewStatus, StatusConfig> = {
  LOOKS_SAFE: {
    label: 'Looks Safe',
    bg: COLORS.safeSoft,
    color: COLORS.safe,
    border: COLORS.safeBorder,
  },
  NEEDS_REVIEW: {
    label: 'Needs Review',
    bg: COLORS.warnSoft,
    color: COLORS.warn,
    border: COLORS.warnBorder,
  },
  APPROVED_BY_CLERK: {
    label: 'Approved',
    bg: COLORS.approvedSoft,
    color: COLORS.approved,
    border: '#99F6E4',
  },
  REJECTED: {
    label: 'Rejected',
    bg: COLORS.dangerSoft,
    color: COLORS.danger,
    border: COLORS.dangerBorder,
  },
};

export interface StatusBadgeProps {
  status: ReviewStatus;
  compact?: boolean;
}

export default function StatusBadge({
  status,
  compact = false,
}: StatusBadgeProps): React.ReactElement {
  const cfg = STATUS_MAP[status] || STATUS_MAP.NEEDS_REVIEW;
  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: cfg.bg,
          borderColor: cfg.border,
          paddingHorizontal: compact ? 8 : 10,
          paddingVertical: compact ? 3 : 4,
        },
      ]}
    >
      <Text
        style={[
          styles.text,
          { color: cfg.color, fontSize: compact ? 11 : 12 },
        ]}
      >
        {cfg.label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  text: {
    fontWeight: '700',
  },
});

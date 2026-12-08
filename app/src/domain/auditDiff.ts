import {
  normalizeMoneyString,
  type AdminAuditRow,
  type AdminEntryAuditResponse,
  type EntryServiceSnapshot,
  type PaymentMethod,
} from '@philsalon/shared';
import { formatAedWithCurrency } from './moneyFormat';

export interface AuditFieldDiff {
  field: 'Services' | 'Payment Method' | 'Amount' | 'Tip' | 'Status';
  before: string;
  after: string;
}

export interface AuditTimelineItem {
  id: number;
  changedAt: string;
  changedDubaiTime: string;
  changedByName: string | null;
  diffs: AuditFieldDiff[];
}

interface NormalizedAuditState {
  services: EntryServiceSnapshot[];
  paymentMethod: PaymentMethod;
  amount: string;
  tip: string;
  isVoided: boolean;
}

function formatServicesList(svcs: EntryServiceSnapshot[]): string {
  return svcs.map((s) => s.name).join(', ');
}

function servicesEqual(a: EntryServiceSnapshot[], b: EntryServiceSnapshot[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((s, idx) => s.id === b[idx]?.id && s.name === b[idx]?.name);
}

function toNormalizedState(
  audit: AdminAuditRow,
  fallbackAfter: NormalizedAuditState,
): NormalizedAuditState {
  const p = audit.previous;
  return {
    services: p.services ?? fallbackAfter.services,
    paymentMethod: p.payment_method ?? fallbackAfter.paymentMethod,
    amount: p.amount !== undefined ? normalizeMoneyString(p.amount) : fallbackAfter.amount,
    tip: p.tip !== undefined ? normalizeMoneyString(p.tip) : fallbackAfter.tip,
    isVoided: p.is_voided ?? fallbackAfter.isVoided,
  };
}

/**
 * Computes readable before/after diffs for each audit row (audits ordered newest-first).
 */
export function computeAuditTimeline(
  entry: Pick<
    AdminEntryAuditResponse['entry'],
    'services' | 'paymentMethod' | 'amount' | 'tip' | 'isVoided'
  >,
  audits: AdminAuditRow[],
): AuditTimelineItem[] {
  const result: AuditTimelineItem[] = [];

  let newerState: NormalizedAuditState = {
    services: entry.services,
    paymentMethod: entry.paymentMethod,
    amount: normalizeMoneyString(entry.amount),
    tip: normalizeMoneyString(entry.tip),
    isVoided: entry.isVoided,
  };

  for (const audit of audits) {
    const beforeState = toNormalizedState(audit, newerState);
    const diffs: AuditFieldDiff[] = [];

    if (!servicesEqual(beforeState.services, newerState.services)) {
      diffs.push({
        field: 'Services',
        before: formatServicesList(beforeState.services),
        after: formatServicesList(newerState.services),
      });
    }

    if (beforeState.paymentMethod !== newerState.paymentMethod) {
      diffs.push({
        field: 'Payment Method',
        before: beforeState.paymentMethod,
        after: newerState.paymentMethod,
      });
    }

    if (beforeState.amount !== newerState.amount) {
      diffs.push({
        field: 'Amount',
        before: formatAedWithCurrency(beforeState.amount),
        after: formatAedWithCurrency(newerState.amount),
      });
    }

    if (beforeState.tip !== newerState.tip) {
      diffs.push({
        field: 'Tip',
        before: formatAedWithCurrency(beforeState.tip),
        after: formatAedWithCurrency(newerState.tip),
      });
    }

    if (beforeState.isVoided !== newerState.isVoided) {
      diffs.push({
        field: 'Status',
        before: beforeState.isVoided ? 'Voided' : 'Active',
        after: newerState.isVoided ? 'Voided' : 'Active',
      });
    }

    result.push({
      id: audit.id,
      changedAt: audit.changedAt,
      changedDubaiTime: audit.changedDubaiTime,
      changedByName: audit.changedByName,
      diffs,
    });

    newerState = beforeState;
  }

  return result;
}


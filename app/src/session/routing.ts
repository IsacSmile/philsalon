export interface StartRouteState {
  staffToken: string | null;
  barberToken: string | null;
  lockedBarberId: number | null;
  hasBarberProfile: boolean;
}

export type StartRouteDecision =
  | { action: 'navigate'; route: '/staff-login' | '/barber-picker' | '/(staff)' }
  | { action: 'resolve_locked_barber'; barberId: number };

/**
 * Pure startup router decision used at app boot and unit-tested directly.
 */
export function resolveStartRoute(state: StartRouteState): StartRouteDecision {
  if (state.barberToken && state.hasBarberProfile) {
    return { action: 'navigate', route: '/(staff)' };
  }

  if (!state.staffToken) {
    return { action: 'navigate', route: '/staff-login' };
  }

  if (state.lockedBarberId !== null) {
    return { action: 'resolve_locked_barber', barberId: state.lockedBarberId };
  }

  return { action: 'navigate', route: '/barber-picker' };
}


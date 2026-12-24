import { authenticatedGraphqlRequest } from "./authApi";
import * as gql from "./graphql.generated";
import { invalidateBookingCaches, queryCache } from "./queryCache";

export type AdminDashboardSummary =
  gql.AdminDashboardSummaryQuery["adminDashboardSummary"];
export type AdminDashboardBooking = gql.AdminDashboardBookingFieldsFragment;
export type AdminDashboardFeedback =
  AdminDashboardSummary["openFeedback"][number];

const DASHBOARD_SUMMARY_KEY = "dashboard:summary";
const DASHBOARD_SUMMARY_TTL_MS = 20_000;

export const adminDashboardApi = {
  peekSummary(): { data: AdminDashboardSummary; fresh: boolean } | null {
    return queryCache.peek<AdminDashboardSummary>(DASHBOARD_SUMMARY_KEY);
  },

  async getSummary(options?: {
    force?: boolean;
  }): Promise<AdminDashboardSummary> {
    return queryCache.getOrFetch(
      DASHBOARD_SUMMARY_KEY,
      async () => {
        const data =
          await authenticatedGraphqlRequest<gql.AdminDashboardSummaryQuery>(
            gql.AdminDashboardSummaryDocument,
          );
        return data.adminDashboardSummary;
      },
      { ttlMs: DASHBOARD_SUMMARY_TTL_MS, force: options?.force },
    );
  },

  async completeOverdueBefore(beforeIso: string): Promise<number> {
    const data =
      await authenticatedGraphqlRequest<gql.CompleteOverdueBookingsMutation>(
        gql.CompleteOverdueBookingsDocument,
        { before: beforeIso },
      );
    invalidateBookingCaches();
    return data.completeOverdueBookings;
  },
};

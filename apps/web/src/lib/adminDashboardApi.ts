import { authenticatedGraphqlRequest } from "./authApi";
import * as gql from "./graphql.generated";

export type AdminDashboardSummary =
  gql.AdminDashboardSummaryQuery["adminDashboardSummary"];
export type AdminDashboardBooking = gql.AdminDashboardBookingFieldsFragment;
export type AdminDashboardFeedback =
  AdminDashboardSummary["openFeedback"][number];

export const adminDashboardApi = {
  async getSummary(): Promise<AdminDashboardSummary> {
    const data =
      await authenticatedGraphqlRequest<gql.AdminDashboardSummaryQuery>(
        gql.AdminDashboardSummaryDocument,
      );
    return data.adminDashboardSummary;
  },
};

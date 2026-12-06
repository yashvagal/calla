import { RoutingFormRepository } from "@calcom/features/routing-forms/repositories/RoutingFormRepository";
import { RoutingFormService } from "@calcom/features/routing-forms/services/RoutingFormService";

export function getRoutingFormService() {
  return new RoutingFormService(new RoutingFormRepository());
}

export function getRoutingFormRepository() {
  return new RoutingFormRepository();
}

package services.applicationapi.tripplan.dto;

import jakarta.validation.constraints.NotNull;
import services.applicationapi.tripplan.model.GroupRole;

public record AssignGroupRoleRequest(@NotNull GroupRole role) {
}

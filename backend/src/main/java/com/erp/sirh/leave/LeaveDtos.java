package com.erp.sirh.leave;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public class LeaveDtos {

    public record CreateLeaveRequest(
        Long employeeId,

        @NotNull(message = "Le type de congé est obligatoire")
        Long leaveTypeId,

        @NotNull(message = "La date de début est obligatoire")
        LocalDate startDate,

        @NotNull(message = "La date de fin est obligatoire")
        LocalDate endDate,

        /** Optionnel : calculé à partir des dates (jours ouvrables) s'il est absent. */
        @Positive(message = "Le nombre de jours doit être supérieur à 0")
        BigDecimal totalDays,

        String reason
    ) {
        public CreateLeaveRequest(
            Long leaveTypeId,
            LocalDate startDate,
            LocalDate endDate,
            BigDecimal totalDays,
            String reason
        ) {
            this(null, leaveTypeId, startDate, endDate, totalDays, reason);
        }
    }

    public record DecisionRequest(
        @NotNull(message = "La décision (approved) est obligatoire")
        Boolean approved,
        String comment
    ) {}

    public record LeaveResponse(
        Long id,
        Long employeeId,
        String employeeFullName,
        String leaveTypeCode,
        String leaveTypeName,
        LocalDate startDate,
        LocalDate endDate,
        BigDecimal totalDays,
        String reason,
        LeaveStatus status,
        String approvedByFullName,
        String managerComment,
        String hrComment,
        LocalDateTime createdAt
    ) {}

    public record LeaveBalanceResponse(
        Long id,
        Long employeeId,
        String leaveTypeCode,
        String leaveTypeName,
        Integer year,
        BigDecimal allocatedDays,
        BigDecimal usedDays,
        BigDecimal remainingDays
    ) {}
}
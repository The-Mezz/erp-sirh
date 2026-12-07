package com.erp.sirh.leave;

import com.erp.sirh.leave.LeaveDtos.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/leaves")
@RequiredArgsConstructor
public class LeaveController {

    private final LeaveService leaveService;

    @GetMapping("/types")
    public List<LeaveType> getLeaveTypes() {
        return leaveService.getAllLeaveTypes();
    }

    @GetMapping("/my-balances")
    public List<LeaveBalanceResponse> getMyBalances(
        Authentication auth,
        @RequestParam(required = false) Integer year
    ) {
        return leaveService.getMyBalances(auth.getName(), year);
    }

    @GetMapping("/my-requests")
    public List<LeaveResponse> getMyRequests(Authentication auth) {
        return leaveService.getMyRequests(auth.getName());
    }

    @PostMapping
    public ResponseEntity<LeaveResponse> submitRequest(
        Authentication auth,
        @Valid @RequestBody CreateLeaveRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(leaveService.submitRequest(auth, request));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'HR_DIRECTOR', 'HR_MANAGER', 'MANAGER')")
    public List<LeaveResponse> getAllRequests(Authentication auth, @RequestParam(required = false) LeaveStatus status) {
        return leaveService.getAllRequests(auth, status);
    }

    @PatchMapping("/{id}/manager-review")
    @PreAuthorize("hasAnyRole('MANAGER', 'HR_DIRECTOR', 'ADMIN')")
    public ResponseEntity<LeaveResponse> managerReview(
        @PathVariable Long id,
        Authentication auth,
        @Valid @RequestBody DecisionRequest decision
    ) {
        return ResponseEntity.ok(leaveService.managerReview(id, auth, decision));
    }

    @PatchMapping("/{id}/hr-approve")
    @PreAuthorize("hasAnyRole('ADMIN', 'HR_DIRECTOR', 'HR_MANAGER')")
    public ResponseEntity<LeaveResponse> hrApprove(
        @PathVariable Long id,
        Authentication auth,
        @Valid @RequestBody DecisionRequest decision
    ) {
        return ResponseEntity.ok(leaveService.hrFinalApproval(id, auth, decision));
    }
}
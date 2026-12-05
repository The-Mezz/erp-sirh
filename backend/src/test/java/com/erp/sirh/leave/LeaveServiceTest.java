package com.erp.sirh.leave;

import com.erp.sirh.employee.Employee;
import com.erp.sirh.employee.EmployeeRepository;
import com.erp.sirh.leave.LeaveDtos.CreateLeaveRequest;
import com.erp.sirh.leave.LeaveDtos.DecisionRequest;
import com.erp.sirh.leave.LeaveDtos.LeaveResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class LeaveServiceTest {

    private static final String EMAIL = "omar@erp.ma";

    @Mock private LeaveTypeRepository leaveTypeRepository;
    @Mock private LeaveBalanceRepository leaveBalanceRepository;
    @Mock private LeaveRequestRepository leaveRequestRepository;
    @Mock private EmployeeRepository employeeRepository;
    @InjectMocks private LeaveService leaveService;

    private Employee employee;
    private LeaveType annual;
    private LeaveBalance balance;

    @BeforeEach
    void setUp() {
        employee = Employee.builder().id(1L).matricule("EMP-001").firstName("Omar").lastName("Test").build();
        annual = LeaveType.builder().id(2L).code("CA").name("Congé annuel")
            .defaultDaysPerYear(new BigDecimal("18")).paid(true).requiresApproval(true).build();
        balance = LeaveBalance.builder().id(3L).employee(employee).leaveType(annual).year(2026)
            .allocatedDays(new BigDecimal("18")).usedDays(new BigDecimal("10")).remainingDays(new BigDecimal("8")).build();
    }

    private void givenExistingBalance() {
        when(leaveTypeRepository.findAll()).thenReturn(List.of(annual));
        when(leaveBalanceRepository.findByEmployeeIdAndLeaveTypeIdAndYear(1L, 2L, 2026)).thenReturn(Optional.of(balance));
    }

    private CreateLeaveRequest request(String days) {
        return new CreateLeaveRequest(2L, LocalDate.of(2026, 12, 21), LocalDate.of(2026, 12, 25), new BigDecimal(days), "Vacances");
    }

    @Test
    void rejectsEndBeforeStart() {
        CreateLeaveRequest bad = new CreateLeaveRequest(2L, LocalDate.of(2026, 12, 25), LocalDate.of(2026, 12, 21), BigDecimal.ONE, null);
        assertThatThrownBy(() -> leaveService.submitRequest(EMAIL, bad)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void submitWithinBalanceIsPending() {
        when(employeeRepository.findByUserEmail(EMAIL)).thenReturn(Optional.of(employee));
        when(leaveTypeRepository.findById(2L)).thenReturn(Optional.of(annual));
        givenExistingBalance();
        when(leaveRequestRepository.save(any(LeaveRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        LeaveResponse r = leaveService.submitRequest(EMAIL, request("5"));

        assertThat(r.status()).isEqualTo(LeaveStatus.PENDING);
        assertThat(r.leaveTypeCode()).isEqualTo("CA");
    }

    @Test
    void submitBeyondBalanceIsRejected() {
        when(employeeRepository.findByUserEmail(EMAIL)).thenReturn(Optional.of(employee));
        when(leaveTypeRepository.findById(2L)).thenReturn(Optional.of(annual));
        givenExistingBalance();

        assertThatThrownBy(() -> leaveService.submitRequest(EMAIL, request("9")))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("Solde insuffisant");
        verify(leaveRequestRepository, never()).save(any());
    }

    @Test
    void missingBalanceIsInitialisedFromLeaveTypeDefault() {
        when(employeeRepository.findByUserEmail(EMAIL)).thenReturn(Optional.of(employee));
        when(leaveTypeRepository.findById(2L)).thenReturn(Optional.of(annual));
        when(leaveTypeRepository.findAll()).thenReturn(List.of(annual));
        LeaveBalance fresh = LeaveBalance.builder().employee(employee).leaveType(annual).year(2026)
            .allocatedDays(new BigDecimal("18")).usedDays(BigDecimal.ZERO).remainingDays(new BigDecimal("18")).build();
        when(leaveBalanceRepository.findByEmployeeIdAndLeaveTypeIdAndYear(1L, 2L, 2026))
            .thenReturn(Optional.empty(), Optional.of(fresh));
        when(leaveRequestRepository.save(any(LeaveRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        leaveService.submitRequest(EMAIL, request("15"));

        verify(leaveBalanceRepository).save(any(LeaveBalance.class));
    }

    private LeaveRequest pendingRequest(LeaveStatus status, String days) {
        return LeaveRequest.builder().id(7L).employee(employee).leaveType(annual)
            .startDate(LocalDate.of(2026, 12, 21)).endDate(LocalDate.of(2026, 12, 25))
            .totalDays(new BigDecimal(days)).status(status).build();
    }

    @Test
    void managerApprovalMovesToApprovedByManager() {
        LeaveRequest lr = pendingRequest(LeaveStatus.PENDING, "5");
        when(leaveRequestRepository.findById(7L)).thenReturn(Optional.of(lr));
        when(employeeRepository.findByUserEmail(anyString())).thenReturn(Optional.empty());
        when(leaveRequestRepository.save(any(LeaveRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        LeaveResponse r = leaveService.managerReview(7L, "manager@erp.ma", new DecisionRequest(true, "OK"));

        assertThat(r.status()).isEqualTo(LeaveStatus.APPROVED_BY_MANAGER);
        assertThat(r.managerComment()).isEqualTo("OK");
    }

    @Test
    void managerCannotReviewNonPendingRequest() {
        when(leaveRequestRepository.findById(7L)).thenReturn(Optional.of(pendingRequest(LeaveStatus.APPROVED, "5")));
        assertThatThrownBy(() -> leaveService.managerReview(7L, "m@erp.ma", new DecisionRequest(true, null)))
            .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void hrApprovalDebitsBalance() {
        LeaveRequest lr = pendingRequest(LeaveStatus.APPROVED_BY_MANAGER, "5");
        when(leaveRequestRepository.findById(7L)).thenReturn(Optional.of(lr));
        when(employeeRepository.findByUserEmail(anyString())).thenReturn(Optional.empty());
        givenExistingBalance();
        when(leaveRequestRepository.save(any(LeaveRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        LeaveResponse r = leaveService.hrFinalApproval(7L, "rh@erp.ma", new DecisionRequest(true, "Validé"));

        assertThat(r.status()).isEqualTo(LeaveStatus.APPROVED);
        assertThat(balance.getUsedDays()).isEqualByComparingTo("15");
        assertThat(balance.getRemainingDays()).isEqualByComparingTo("3");
    }

    @Test
    void hrRejectionLeavesBalanceUntouched() {
        LeaveRequest lr = pendingRequest(LeaveStatus.PENDING, "5");
        when(leaveRequestRepository.findById(7L)).thenReturn(Optional.of(lr));
        when(employeeRepository.findByUserEmail(anyString())).thenReturn(Optional.empty());
        when(leaveRequestRepository.save(any(LeaveRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        LeaveResponse r = leaveService.hrFinalApproval(7L, "rh@erp.ma", new DecisionRequest(false, "Non"));

        assertThat(r.status()).isEqualTo(LeaveStatus.REJECTED);
        verify(leaveBalanceRepository, never()).save(any());
    }

    @Test
    void hrCannotReopenClosedRequest() {
        when(leaveRequestRepository.findById(7L)).thenReturn(Optional.of(pendingRequest(LeaveStatus.REJECTED, "5")));
        assertThatThrownBy(() -> leaveService.hrFinalApproval(7L, "rh@erp.ma", new DecisionRequest(true, null)))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("clôturée");
    }

    @Test
    void balancesForUserWithoutEmployeeRecordAreEmpty() {
        when(employeeRepository.findByUserEmail("admin@erp.ma")).thenReturn(Optional.empty());
        assertThat(leaveService.getMyBalances("admin@erp.ma", 2026)).isEmpty();
    }
}

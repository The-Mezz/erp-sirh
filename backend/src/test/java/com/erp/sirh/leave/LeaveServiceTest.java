package com.erp.sirh.leave;

import com.erp.sirh.employee.Employee;
import com.erp.sirh.employee.EmployeeRepository;
import com.erp.sirh.leave.LeaveDtos.CreateLeaveRequest;
import com.erp.sirh.leave.LeaveDtos.DecisionRequest;
import com.erp.sirh.leave.LeaveDtos.LeaveResponse;
import com.erp.sirh.security.AccessScope;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyLong;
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
    private LeaveService leaveService;

    private Employee employee;
    private LeaveType annual;
    private LeaveBalance balance;

    private static Authentication auth(String email, String... roles) {
        return new UsernamePasswordAuthenticationToken(email, null,
            java.util.Arrays.stream(roles).map(r -> new SimpleGrantedAuthority("ROLE_" + r)).toList());
    }

    private static final Authentication EMPLOYEE_AUTH = auth(EMAIL, "EMPLOYEE");
    private static final Authentication HR_AUTH = auth("rh@erp.ma", "HR_MANAGER");
    private static final Authentication DIRECTOR_AUTH = auth("drh@erp.ma", "HR_DIRECTOR");

    @BeforeEach
    void setUp() {
        leaveService = new LeaveService(leaveTypeRepository, leaveBalanceRepository, leaveRequestRepository,
            employeeRepository, new AccessScope(employeeRepository));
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

    /** Du lundi 21 au samedi 26 décembre 2026 : 6 jours ouvrables. */
    private CreateLeaveRequest request(String days) {
        return new CreateLeaveRequest(2L, LocalDate.of(2026, 12, 21), LocalDate.of(2026, 12, 26), new BigDecimal(days), "Vacances");
    }

    /** Du lundi 14 au samedi 26 décembre 2026 : 12 jours ouvrables (le dimanche 20 est exclu). */
    private CreateLeaveRequest twoWeeks() {
        return new CreateLeaveRequest(2L, LocalDate.of(2026, 12, 14), LocalDate.of(2026, 12, 26), null, "Vacances");
    }

    @Test
    void rejectsEndBeforeStart() {
        CreateLeaveRequest bad = new CreateLeaveRequest(2L, LocalDate.of(2026, 12, 25), LocalDate.of(2026, 12, 21), BigDecimal.ONE, null);
        assertThatThrownBy(() -> leaveService.submitRequest(EMPLOYEE_AUTH, bad)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void submitWithinBalanceIsPending() {
        when(employeeRepository.findByUserEmail(EMAIL)).thenReturn(Optional.of(employee));
        when(leaveTypeRepository.findById(2L)).thenReturn(Optional.of(annual));
        givenExistingBalance();
        when(leaveRequestRepository.save(any(LeaveRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        LeaveResponse r = leaveService.submitRequest(EMPLOYEE_AUTH, request("6"));

        assertThat(r.status()).isEqualTo(LeaveStatus.PENDING);
        assertThat(r.totalDays()).isEqualByComparingTo("6");
        assertThat(r.leaveTypeCode()).isEqualTo("CA");
    }

    @Test
    void submitBeyondBalanceIsRejected() {
        when(employeeRepository.findByUserEmail(EMAIL)).thenReturn(Optional.of(employee));
        when(leaveTypeRepository.findById(2L)).thenReturn(Optional.of(annual));
        givenExistingBalance();

        assertThatThrownBy(() -> leaveService.submitRequest(EMPLOYEE_AUTH, twoWeeks()))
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

        leaveService.submitRequest(EMPLOYEE_AUTH, request("6"));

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

        LeaveResponse r = leaveService.managerReview(7L, DIRECTOR_AUTH, new DecisionRequest(true, "OK"));

        assertThat(r.status()).isEqualTo(LeaveStatus.APPROVED_BY_MANAGER);
        assertThat(r.managerComment()).isEqualTo("OK");
    }

    @Test
    void managerCannotReviewNonPendingRequest() {
        when(leaveRequestRepository.findById(7L)).thenReturn(Optional.of(pendingRequest(LeaveStatus.APPROVED, "5")));
        assertThatThrownBy(() -> leaveService.managerReview(7L, DIRECTOR_AUTH, new DecisionRequest(true, null)))
            .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void hrApprovalDebitsBalance() {
        LeaveRequest lr = pendingRequest(LeaveStatus.APPROVED_BY_MANAGER, "5");
        when(leaveRequestRepository.findById(7L)).thenReturn(Optional.of(lr));
        when(employeeRepository.findByUserEmail(anyString())).thenReturn(Optional.empty());
        givenExistingBalance();
        when(leaveRequestRepository.save(any(LeaveRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        LeaveResponse r = leaveService.hrFinalApproval(7L, HR_AUTH, new DecisionRequest(true, "Validé"));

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

        LeaveResponse r = leaveService.hrFinalApproval(7L, HR_AUTH, new DecisionRequest(false, "Non"));

        assertThat(r.status()).isEqualTo(LeaveStatus.REJECTED);
        verify(leaveBalanceRepository, never()).save(any());
    }

    @Test
    void hrCannotReopenClosedRequest() {
        when(leaveRequestRepository.findById(7L)).thenReturn(Optional.of(pendingRequest(LeaveStatus.REJECTED, "5")));
        assertThatThrownBy(() -> leaveService.hrFinalApproval(7L, HR_AUTH, new DecisionRequest(true, null)))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("clôturée");
    }

    @Test
    void balancesForUserWithoutEmployeeRecordAreEmpty() {
        when(employeeRepository.findByUserEmail("admin@erp.ma")).thenReturn(Optional.empty());
        assertThat(leaveService.getMyBalances("admin@erp.ma", 2026)).isEmpty();
    }

    // --- Décompte des jours et chevauchements ---

    @Test
    void daysAreComputedFromDatesWhenMissing() {
        when(employeeRepository.findByUserEmail(EMAIL)).thenReturn(Optional.of(employee));
        when(leaveTypeRepository.findById(2L)).thenReturn(Optional.of(annual));
        balance.setRemainingDays(new BigDecimal("18"));
        givenExistingBalance();
        when(leaveRequestRepository.save(any(LeaveRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        LeaveResponse r = leaveService.submitRequest(EMPLOYEE_AUTH, twoWeeks());

        assertThat(r.totalDays()).isEqualByComparingTo("12");
    }

    @Test
    void underDeclaredDaysAreRejected() {
        when(employeeRepository.findByUserEmail(EMAIL)).thenReturn(Optional.of(employee));
        CreateLeaveRequest cheat = new CreateLeaveRequest(2L, LocalDate.of(2026, 12, 14), LocalDate.of(2026, 12, 26),
            new BigDecimal("0.5"), null);

        assertThatThrownBy(() -> leaveService.submitRequest(EMPLOYEE_AUTH, cheat))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("ne correspond pas");
        verify(leaveRequestRepository, never()).save(any());
    }

    @Test
    void overDeclaredDaysAreRejected() {
        when(employeeRepository.findByUserEmail(EMAIL)).thenReturn(Optional.of(employee));
        assertThatThrownBy(() -> leaveService.submitRequest(EMPLOYEE_AUTH, request("7")))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("dépasse");
    }

    @Test
    void halfDayLessIsAccepted() {
        when(employeeRepository.findByUserEmail(EMAIL)).thenReturn(Optional.of(employee));
        when(leaveTypeRepository.findById(2L)).thenReturn(Optional.of(annual));
        givenExistingBalance();
        when(leaveRequestRepository.save(any(LeaveRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        assertThat(leaveService.submitRequest(EMPLOYEE_AUTH, request("5.5")).totalDays()).isEqualByComparingTo("5.5");
    }

    @Test
    void overlappingRequestIsRejected() {
        when(employeeRepository.findByUserEmail(EMAIL)).thenReturn(Optional.of(employee));
        when(leaveRequestRepository.existsOverlapping(anyLong(), any(), any(), anyCollection())).thenReturn(true);

        assertThatThrownBy(() -> leaveService.submitRequest(EMPLOYEE_AUTH, request("6")))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("existe déjà");
        verify(leaveRequestRepository, never()).save(any());
    }

    // --- Périmètre manager ---

    @Test
    void employeeCannotFileLeaveForSomeoneElse() {
        Employee other = Employee.builder().id(9L).firstName("Autre").lastName("Personne").build();
        when(employeeRepository.findByUserEmail(EMAIL)).thenReturn(Optional.of(employee));
        when(employeeRepository.findById(9L)).thenReturn(Optional.of(other));
        CreateLeaveRequest forOther = new CreateLeaveRequest(9L, 2L, LocalDate.of(2026, 12, 21), LocalDate.of(2026, 12, 21),
            BigDecimal.ONE, null);

        assertThatThrownBy(() -> leaveService.submitRequest(EMPLOYEE_AUTH, forOther))
            .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void managerCannotReviewLeaveOutsideTeam() {
        Employee mgr = Employee.builder().id(20L).firstName("Mgr").lastName("A").build();
        Employee otherMgr = Employee.builder().id(21L).firstName("Mgr").lastName("B").build();
        employee.setManager(otherMgr);
        when(leaveRequestRepository.findById(7L)).thenReturn(Optional.of(pendingRequest(LeaveStatus.PENDING, "5")));
        when(employeeRepository.findByUserEmail("mgr@erp.ma")).thenReturn(Optional.of(mgr));

        assertThatThrownBy(() -> leaveService.managerReview(7L, auth("mgr@erp.ma", "MANAGER"), new DecisionRequest(true, null)))
            .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void managerCanReviewOwnTeamMember() {
        Employee mgr = Employee.builder().id(20L).firstName("Mgr").lastName("A").build();
        employee.setManager(mgr);
        when(leaveRequestRepository.findById(7L)).thenReturn(Optional.of(pendingRequest(LeaveStatus.PENDING, "5")));
        when(employeeRepository.findByUserEmail("mgr@erp.ma")).thenReturn(Optional.of(mgr));
        when(leaveRequestRepository.save(any(LeaveRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        LeaveResponse r = leaveService.managerReview(7L, auth("mgr@erp.ma", "MANAGER"), new DecisionRequest(true, null));

        assertThat(r.status()).isEqualTo(LeaveStatus.APPROVED_BY_MANAGER);
    }

    @Test
    void nobodyApprovesTheirOwnLeave() {
        when(leaveRequestRepository.findById(7L)).thenReturn(Optional.of(pendingRequest(LeaveStatus.PENDING, "5")));
        when(employeeRepository.findByUserEmail(EMAIL)).thenReturn(Optional.of(employee));

        assertThatThrownBy(() -> leaveService.hrFinalApproval(7L, auth(EMAIL, "HR_MANAGER"), new DecisionRequest(true, null)))
            .isInstanceOf(AccessDeniedException.class);
    }
}

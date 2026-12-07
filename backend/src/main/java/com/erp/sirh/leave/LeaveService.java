package com.erp.sirh.leave;

import com.erp.sirh.common.ResourceNotFoundException;
import com.erp.sirh.employee.Employee;
import com.erp.sirh.employee.EmployeeRepository;
import com.erp.sirh.leave.LeaveDtos.*;
import com.erp.sirh.security.AccessScope;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class LeaveService {

    private final LeaveTypeRepository leaveTypeRepository;
    private final LeaveBalanceRepository leaveBalanceRepository;
    private final LeaveRequestRepository leaveRequestRepository;
    private final EmployeeRepository employeeRepository;
    private final AccessScope accessScope;

    /** Statuts qui réservent des jours : une nouvelle demande ne peut pas les chevaucher. */
    private static final Set<LeaveStatus> ACTIVE_STATUSES =
        EnumSet.of(LeaveStatus.PENDING, LeaveStatus.APPROVED_BY_MANAGER, LeaveStatus.APPROVED);

    @Transactional(readOnly = true)
    public List<LeaveType> getAllLeaveTypes() {
        return leaveTypeRepository.findAll();
    }

    @Transactional
    public List<LeaveBalanceResponse> getMyBalances(String email, Integer year) {
        Employee emp = employeeRepository.findByUserEmail(email).orElse(null);
        if (emp == null) {
            return List.of();
        }
        int targetYear = (year != null) ? year : LocalDate.now().getYear();
        ensureBalancesInitialized(emp, targetYear);
        return leaveBalanceRepository.findByEmployeeIdAndYear(emp.getId(), targetYear).stream()
            .map(this::toBalanceResponse)
            .toList();
    }

    @Transactional
    public LeaveResponse submitRequest(Authentication auth, CreateLeaveRequest req) {
        if (req.endDate().isBefore(req.startDate())) {
            throw new IllegalArgumentException("La date de fin doit être postérieure ou égale à la date de début");
        }

        Employee self = employeeRepository.findByUserEmail(auth.getName()).orElse(null);
        Employee emp;
        if (req.employeeId() != null && (self == null || !req.employeeId().equals(self.getId()))) {
            emp = employeeRepository.findById(req.employeeId())
                .orElseThrow(() -> new ResourceNotFoundException("Employé introuvable : ID " + req.employeeId()));
            accessScope.requireCanManage(auth, emp);
        } else if (self != null) {
            emp = self;
        } else {
            throw new IllegalArgumentException("Aucune fiche employé n'est liée à votre compte : choisissez un employé.");
        }

        BigDecimal totalDays = LeaveDays.resolve(
            req.startDate(), req.endDate(), req.totalDays(), accessScope.hasCompanyWideAccess(auth));

        if (leaveRequestRepository.existsOverlapping(emp.getId(), req.startDate(), req.endDate(), ACTIVE_STATUSES)) {
            throw new IllegalArgumentException("Une demande de congé existe déjà sur tout ou partie de cette période");
        }

        LeaveType leaveType = leaveTypeRepository.findById(req.leaveTypeId())
            .orElseThrow(() -> new ResourceNotFoundException("Type de congé introuvable : ID " + req.leaveTypeId()));

        int year = req.startDate().getYear();
        ensureBalancesInitialized(emp, year);

        LeaveBalance balance = leaveBalanceRepository
            .findByEmployeeIdAndLeaveTypeIdAndYear(emp.getId(), leaveType.getId(), year)
            .orElseThrow(() -> new ResourceNotFoundException("Solde introuvable"));

        if (balance.getRemainingDays().compareTo(totalDays) < 0) {
            throw new IllegalArgumentException("Solde insuffisant : " + balance.getRemainingDays() + " jours restants");
        }

        LeaveRequest entity = LeaveRequest.builder()
            .employee(emp)
            .leaveType(leaveType)
            .startDate(req.startDate())
            .endDate(req.endDate())
            .totalDays(totalDays)
            .reason(req.reason())
            .status(LeaveStatus.PENDING)
            .build();

        return toLeaveResponse(leaveRequestRepository.save(entity));
    }

    @Transactional(readOnly = true)
    public List<LeaveResponse> getMyRequests(String email) {
        Employee emp = employeeRepository.findByUserEmail(email).orElse(null);
        if (emp == null) {
            return List.of();
        }
        return leaveRequestRepository.findByEmployeeIdOrderByCreatedAtDesc(emp.getId()).stream()
            .map(this::toLeaveResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public List<LeaveResponse> getAllRequests(Authentication auth, LeaveStatus status) {
        List<LeaveRequest> list;
        if (accessScope.hasCompanyWideAccess(auth)) {
            list = (status != null)
                ? leaveRequestRepository.findByStatusOrderByCreatedAtDesc(status)
                : leaveRequestRepository.findAll();
        } else {
            // Manager : uniquement les demandes de son équipe directe et les siennes
            Employee me = accessScope.currentEmployee(auth).orElse(null);
            if (me == null) {
                return List.of();
            }
            List<LeaveRequest> team = new java.util.ArrayList<>(
                leaveRequestRepository.findByEmployeeManagerIdOrderByCreatedAtDesc(me.getId()));
            team.addAll(leaveRequestRepository.findByEmployeeIdOrderByCreatedAtDesc(me.getId()));
            list = team.stream()
                .filter(lr -> status == null || lr.getStatus() == status)
                .toList();
        }
        return list.stream().map(this::toLeaveResponse).toList();
    }

    @Transactional
    public LeaveResponse managerReview(Long requestId, Authentication auth, DecisionRequest decision) {
        LeaveRequest lr = leaveRequestRepository.findById(requestId)
            .orElseThrow(() -> new ResourceNotFoundException("Demande de congé introuvable : ID " + requestId));

        if (lr.getStatus() != LeaveStatus.PENDING) {
            throw new IllegalArgumentException("Seule une demande en attente (PENDING) peut être traitée par le manager");
        }

        accessScope.requireNotSelf(auth, lr.getEmployee(), "Vous ne pouvez pas valider votre propre demande de congé.");
        // ADMIN / HR_DIRECTOR peuvent donner l'avis manager pour tout le monde ; un MANAGER seulement pour son équipe
        if (!AccessScope.hasAnyRole(auth, "ADMIN", "HR_DIRECTOR") && !accessScope.isDirectManagerOf(auth, lr.getEmployee())) {
            throw new AccessDeniedException("Cette demande ne concerne pas un membre de votre équipe.");
        }

        Employee approver = employeeRepository.findByUserEmail(auth.getName()).orElse(null);
        lr.setApprovedBy(approver);
        lr.setManagerComment(decision.comment());
        lr.setStatus(Boolean.TRUE.equals(decision.approved()) ? LeaveStatus.APPROVED_BY_MANAGER : LeaveStatus.REJECTED);

        return toLeaveResponse(leaveRequestRepository.save(lr));
    }

    @Transactional
    public LeaveResponse hrFinalApproval(Long requestId, Authentication auth, DecisionRequest decision) {
        LeaveRequest lr = leaveRequestRepository.findById(requestId)
            .orElseThrow(() -> new ResourceNotFoundException("Demande de congé introuvable : ID " + requestId));

        if (lr.getStatus() != LeaveStatus.PENDING && lr.getStatus() != LeaveStatus.APPROVED_BY_MANAGER) {
            throw new IllegalArgumentException("Cette demande a déjà été clôturée (" + lr.getStatus() + ")");
        }

        accessScope.requireNotSelf(auth, lr.getEmployee(), "Vous ne pouvez pas valider votre propre demande de congé.");

        Employee approver = employeeRepository.findByUserEmail(auth.getName()).orElse(null);
        lr.setApprovedBy(approver);
        lr.setHrComment(decision.comment());

        if (Boolean.TRUE.equals(decision.approved())) {
            int year = lr.getStartDate().getYear();
            ensureBalancesInitialized(lr.getEmployee(), year);
            LeaveBalance balance = leaveBalanceRepository
                .findByEmployeeIdAndLeaveTypeIdAndYear(lr.getEmployee().getId(), lr.getLeaveType().getId(), year)
                .orElseThrow(() -> new ResourceNotFoundException("Solde de congés introuvable"));

            if (balance.getRemainingDays().compareTo(lr.getTotalDays()) < 0) {
                throw new IllegalArgumentException("Solde insuffisant au moment de la validation RH");
            }

            balance.setUsedDays(balance.getUsedDays().add(lr.getTotalDays()));
            balance.setRemainingDays(balance.getRemainingDays().subtract(lr.getTotalDays()));
            leaveBalanceRepository.save(balance);

            lr.setStatus(LeaveStatus.APPROVED);
        } else {
            lr.setStatus(LeaveStatus.REJECTED);
        }

        return toLeaveResponse(leaveRequestRepository.save(lr));
    }

    private void ensureBalancesInitialized(Employee employee, int year) {
        List<LeaveType> types = leaveTypeRepository.findAll();
        for (LeaveType lt : types) {
            if (leaveBalanceRepository.findByEmployeeIdAndLeaveTypeIdAndYear(employee.getId(), lt.getId(), year).isEmpty()) {
                leaveBalanceRepository.save(LeaveBalance.builder()
                    .employee(employee)
                    .leaveType(lt)
                    .year(year)
                    .allocatedDays(lt.getDefaultDaysPerYear())
                    .usedDays(BigDecimal.ZERO)
                    .remainingDays(lt.getDefaultDaysPerYear())
                    .build());
            }
        }
    }

    private LeaveResponse toLeaveResponse(LeaveRequest lr) {
        String approverName = lr.getApprovedBy() != null
            ? lr.getApprovedBy().getFirstName() + " " + lr.getApprovedBy().getLastName()
            : null;
        return new LeaveResponse(
            lr.getId(),
            lr.getEmployee().getId(),
            lr.getEmployee().getFirstName() + " " + lr.getEmployee().getLastName(),
            lr.getLeaveType().getCode(),
            lr.getLeaveType().getName(),
            lr.getStartDate(),
            lr.getEndDate(),
            lr.getTotalDays(),
            lr.getReason(),
            lr.getStatus(),
            approverName,
            lr.getManagerComment(),
            lr.getHrComment(),
            lr.getCreatedAt()
        );
    }

    private LeaveBalanceResponse toBalanceResponse(LeaveBalance b) {
        return new LeaveBalanceResponse(
            b.getId(),
            b.getEmployee().getId(),
            b.getLeaveType().getCode(),
            b.getLeaveType().getName(),
            b.getYear(),
            b.getAllocatedDays(),
            b.getUsedDays(),
            b.getRemainingDays()
        );
    }
}
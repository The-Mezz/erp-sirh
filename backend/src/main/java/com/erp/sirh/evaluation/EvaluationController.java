package com.erp.sirh.evaluation;

import com.erp.sirh.common.ResourceNotFoundException;
import com.erp.sirh.employee.Employee;
import com.erp.sirh.employee.EmployeeRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import com.erp.sirh.security.AccessScope;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/evaluations")
@RequiredArgsConstructor
public class EvaluationController {

    private final EvaluationRepository evaluationRepository;
    private final EmployeeRepository employeeRepository;
    private final AccessScope accessScope;

    public record CreateEvaluationRequest(
        @NotNull Long employeeId,
        Long evaluatorId,
        @NotBlank String reviewPeriod,
        @NotNull LocalDate reviewDate,
        @DecimalMin("0.0") @DecimalMax("5.0") BigDecimal overallScore,
        String objectivesAchieved,
        String strengths,
        String areasForImprovement,
        EvaluationStatus status
    ) {}

    public record EvaluationResponse(
        Long id,
        Long employeeId,
        String employeeFullName,
        Long evaluatorId,
        String evaluatorFullName,
        String reviewPeriod,
        LocalDate reviewDate,
        BigDecimal overallScore,
        String objectivesAchieved,
        String strengths,
        String areasForImprovement,
        EvaluationStatus status
    ) {}

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'HR_DIRECTOR', 'HR_MANAGER', 'MANAGER')")
    @Transactional(readOnly = true)
    public List<EvaluationResponse> getAllEvaluations(Authentication auth) {
        if (accessScope.hasCompanyWideAccess(auth)) {
            return evaluationRepository.findAll().stream().map(this::toResponse).toList();
        }
        // Manager : évaluations de son équipe directe, celles qu'il a rédigées et les siennes
        return accessScope.currentEmployee(auth)
            .map(me -> evaluationRepository.findAll().stream()
                .filter(ev -> me.getId().equals(ev.getEmployee().getId())
                    || (ev.getEvaluator() != null && me.getId().equals(ev.getEvaluator().getId()))
                    || accessScope.isDirectManagerOf(auth, ev.getEmployee()))
                .map(this::toResponse)
                .toList())
            .orElseGet(List::of);
    }

    @GetMapping("/me")
    @Transactional(readOnly = true)
    public List<EvaluationResponse> getMyEvaluations(Authentication auth) {
        return employeeRepository.findByUserEmail(auth.getName())
            .map(emp -> evaluationRepository.findByEmployeeIdOrderByReviewDateDesc(emp.getId()).stream()
                .map(this::toResponse)
                .toList())
            .orElseGet(List::of);
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'HR_DIRECTOR', 'HR_MANAGER', 'MANAGER')")
    @Transactional
    public ResponseEntity<EvaluationResponse> createEvaluation(
        @Valid @RequestBody CreateEvaluationRequest req,
        Authentication auth
    ) {
        Employee emp = employeeRepository.findById(req.employeeId())
            .orElseThrow(() -> new ResourceNotFoundException("Employé introuvable : ID " + req.employeeId()));
        accessScope.requireNotSelf(auth, emp, "Vous ne pouvez pas rédiger votre propre évaluation.");
        accessScope.requireCanManage(auth, emp);

        Employee evaluator = (req.evaluatorId() != null)
            ? employeeRepository.findById(req.evaluatorId())
                .orElseThrow(() -> new ResourceNotFoundException("Évaluateur introuvable : ID " + req.evaluatorId()))
            : employeeRepository.findByUserEmail(auth.getName()).orElse(emp);

        Evaluation saved = evaluationRepository.save(Evaluation.builder()
            .employee(emp)
            .evaluator(evaluator)
            .reviewPeriod(req.reviewPeriod().trim())
            .reviewDate(req.reviewDate())
            .overallScore(req.overallScore())
            .objectivesAchieved(req.objectivesAchieved())
            .strengths(req.strengths())
            .areasForImprovement(req.areasForImprovement())
            .status(req.status() != null ? req.status() : EvaluationStatus.SUBMITTED)
            .build());

        return ResponseEntity.status(HttpStatus.CREATED).body(toResponse(saved));
    }

    @PatchMapping("/{id}/acknowledge")
    @Transactional
    public ResponseEntity<EvaluationResponse> acknowledgeEvaluation(
        @PathVariable Long id,
        Authentication auth
    ) {
        Evaluation ev = evaluationRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Évaluation introuvable : ID " + id));

        boolean isAdminOrHr = auth.getAuthorities().stream()
            .anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN") || a.getAuthority().equals("ROLE_HR_DIRECTOR"));
        String ownerEmail = (ev.getEmployee() != null && ev.getEmployee().getUser() != null)
            ? ev.getEmployee().getUser().getEmail()
            : null;

        if (!isAdminOrHr && (ownerEmail == null || !ownerEmail.equalsIgnoreCase(auth.getName()))) {
            throw new AccessDeniedException("Vous ne pouvez accuser réception que de vos propres évaluations.");
        }

        ev.setStatus(EvaluationStatus.ACKNOWLEDGED);
        return ResponseEntity.ok(toResponse(evaluationRepository.save(ev)));
    }

    private EvaluationResponse toResponse(Evaluation e) {
        return new EvaluationResponse(
            e.getId(),
            e.getEmployee().getId(),
            e.getEmployee().getFirstName() + " " + e.getEmployee().getLastName(),
            e.getEvaluator().getId(),
            e.getEvaluator().getFirstName() + " " + e.getEvaluator().getLastName(),
            e.getReviewPeriod(),
            e.getReviewDate(),
            e.getOverallScore(),
            e.getObjectivesAchieved(),
            e.getStrengths(),
            e.getAreasForImprovement(),
            e.getStatus()
        );
    }
}
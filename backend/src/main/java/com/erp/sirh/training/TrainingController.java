package com.erp.sirh.training;

import com.erp.sirh.common.ResourceNotFoundException;
import com.erp.sirh.employee.Employee;
import com.erp.sirh.employee.EmployeeRepository;
import com.erp.sirh.training.TrainingEnums.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import com.erp.sirh.security.AccessScope;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/trainings")
@RequiredArgsConstructor
public class TrainingController {

    private final TrainingRepository trainingRepository;
    private final TrainingEnrollmentRepository enrollmentRepository;
    private final EmployeeRepository employeeRepository;
    private final AccessScope accessScope;

    public record TrainingRequest(
        @NotBlank String title,
        String description,
        String trainer,
        String category,
        @NotNull LocalDate startDate,
        @NotNull LocalDate endDate,
        String location,
        Integer maxParticipants
    ) {}

    public record EnrollmentResponse(
        Long id,
        Long trainingId,
        String trainingTitle,
        Long employeeId,
        String employeeFullName,
        EnrollmentStatus status,
        BigDecimal score,
        String feedback
    ) {}

    @GetMapping
    public List<Training> getAllTrainings() {
        return trainingRepository.findAll();
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'HR_DIRECTOR', 'HR_MANAGER')")
    public ResponseEntity<Training> createTraining(@Valid @RequestBody TrainingRequest req) {
        if (req.endDate().isBefore(req.startDate())) {
            throw new IllegalArgumentException("La date de fin doit être postérieure à la date de début");
        }
        Training t = Training.builder()
            .title(req.title().trim())
            .description(req.description())
            .trainer(req.trainer())
            .category(req.category())
            .startDate(req.startDate())
            .endDate(req.endDate())
            .location(req.location())
            .maxParticipants(req.maxParticipants())
            .build();
        return ResponseEntity.status(HttpStatus.CREATED).body(trainingRepository.save(t));
    }

    @PostMapping("/{trainingId}/enroll/{employeeId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'HR_DIRECTOR', 'HR_MANAGER', 'MANAGER')")
    @Transactional
    public ResponseEntity<EnrollmentResponse> enrollEmployee(
        @PathVariable Long trainingId,
        @PathVariable Long employeeId,
        Authentication auth
    ) {
        Training t = trainingRepository.findById(trainingId)
            .orElseThrow(() -> new ResourceNotFoundException("Formation introuvable : ID " + trainingId));
        Employee emp = employeeRepository.findById(employeeId)
            .orElseThrow(() -> new ResourceNotFoundException("Employé introuvable : ID " + employeeId));
        if (!accessScope.isSelf(auth, emp)) {
            accessScope.requireCanManage(auth, emp);
        }

        if (enrollmentRepository.existsByTrainingIdAndEmployeeId(trainingId, employeeId)) {
            throw new IllegalArgumentException("Cet employé est déjà inscrit à cette formation");
        }
        if (t.getMaxParticipants() != null && enrollmentRepository.countByTrainingId(trainingId) >= t.getMaxParticipants()) {
            throw new IllegalArgumentException("Capacité maximale atteinte pour cette formation");
        }

        TrainingEnrollment saved = enrollmentRepository.save(TrainingEnrollment.builder()
            .training(t)
            .employee(emp)
            .build());

        return ResponseEntity.status(HttpStatus.CREATED).body(toEnrollmentResponse(saved));
    }

    @GetMapping("/{trainingId}/enrollments")
    @PreAuthorize("hasAnyRole('ADMIN', 'HR_DIRECTOR', 'HR_MANAGER', 'MANAGER')")
    @Transactional(readOnly = true)
    public List<EnrollmentResponse> getTrainingEnrollments(@PathVariable Long trainingId) {
        if (!trainingRepository.existsById(trainingId)) {
            throw new ResourceNotFoundException("Formation introuvable : ID " + trainingId);
        }
        return enrollmentRepository.findByTrainingId(trainingId).stream()
            .map(this::toEnrollmentResponse)
            .toList();
    }

    @GetMapping("/me")
    @Transactional(readOnly = true)
    public List<EnrollmentResponse> getMyTrainings(Authentication auth) {
        return employeeRepository.findByUserEmail(auth.getName())
            .map(emp -> enrollmentRepository.findByEmployeeId(emp.getId()).stream()
                .map(this::toEnrollmentResponse)
                .toList())
            .orElseGet(List::of);
    }

    @PatchMapping("/enrollments/{enrollmentId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'HR_DIRECTOR', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<EnrollmentResponse> completeEnrollment(
        @PathVariable Long enrollmentId,
        @RequestParam EnrollmentStatus status,
        @RequestParam(required = false) BigDecimal score,
        @RequestParam(required = false) String feedback
    ) {
        TrainingEnrollment en = enrollmentRepository.findById(enrollmentId)
            .orElseThrow(() -> new ResourceNotFoundException("Inscription introuvable : ID " + enrollmentId));
        en.setStatus(status);
        en.setScore(score);
        en.setFeedback(feedback);
        return ResponseEntity.ok(toEnrollmentResponse(enrollmentRepository.save(en)));
    }

    private EnrollmentResponse toEnrollmentResponse(TrainingEnrollment e) {
        return new EnrollmentResponse(
            e.getId(),
            e.getTraining().getId(),
            e.getTraining().getTitle(),
            e.getEmployee().getId(),
            e.getEmployee().getFirstName() + " " + e.getEmployee().getLastName(),
            e.getStatus(),
            e.getScore(),
            e.getFeedback()
        );
    }
}
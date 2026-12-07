package com.erp.sirh.employee;

import jakarta.validation.Valid;
import com.erp.sirh.security.AccessScope;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/employees")
@RequiredArgsConstructor
public class EmployeeController {

    private final EmployeeService employeeService;
    private final AccessScope accessScope;

    /** RH et paie voient tout le personnel ; un manager ne voit que lui-même et son équipe. */
    private boolean seesEveryone(Authentication auth) {
        return accessScope.hasCompanyWideAccess(auth) || AccessScope.hasAnyRole(auth, "PAYROLL_MANAGER");
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'HR_DIRECTOR', 'HR_MANAGER', 'PAYROLL_MANAGER', 'MANAGER')")
    public List<EmployeeResponse> getAllEmployees(Authentication auth, @RequestParam(required = false) Long departmentId) {
        return seesEveryone(auth)
            ? employeeService.getAllEmployees(departmentId)
            : employeeService.getSelfAndTeam(auth.getName(), departmentId);
    }

    @GetMapping("/me")
    public ResponseEntity<EmployeeResponse> getMyProfile(Authentication authentication) {
        return ResponseEntity.ok(employeeService.getMyProfile(authentication.getName()));
    }

    @GetMapping("/my-team")
    @PreAuthorize("hasAnyRole('MANAGER', 'HR_DIRECTOR', 'ADMIN')")
    public List<EmployeeResponse> getMyTeam(Authentication authentication) {
        return employeeService.getTeamMembers(authentication.getName());
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'HR_DIRECTOR', 'HR_MANAGER', 'PAYROLL_MANAGER', 'MANAGER')")
    public ResponseEntity<EmployeeResponse> getEmployeeById(Authentication auth, @PathVariable Long id) {
        if (!seesEveryone(auth)) {
            Employee target = employeeService.getEntity(id);
            if (!accessScope.isSelf(auth, target)) {
                accessScope.requireCanManage(auth, target);
            }
        }
        return ResponseEntity.ok(employeeService.getEmployeeById(id));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'HR_DIRECTOR', 'HR_MANAGER')")
    public ResponseEntity<EmployeeResponse> createEmployee(@Valid @RequestBody EmployeeRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(employeeService.createEmployee(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'HR_DIRECTOR', 'HR_MANAGER')")
    public ResponseEntity<EmployeeResponse> updateEmployee(
        @PathVariable Long id,
        @Valid @RequestBody EmployeeRequest request
    ) {
        return ResponseEntity.ok(employeeService.updateEmployee(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'HR_DIRECTOR')")
    public ResponseEntity<Void> deleteEmployee(@PathVariable Long id) {
        employeeService.deleteEmployee(id);
        return ResponseEntity.noContent().build();
    }
}
package com.erp.sirh.security;

import com.erp.sirh.employee.Employee;
import com.erp.sirh.employee.EmployeeRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.Objects;
import java.util.Optional;

/**
 * Périmètre de données de l'utilisateur connecté.
 * <ul>
 *   <li>ADMIN, HR_DIRECTOR, HR_MANAGER : toute l'entreprise.</li>
 *   <li>MANAGER : lui-même et ses subordonnés directs (employee.manager = lui).</li>
 * </ul>
 */
@Component
@RequiredArgsConstructor
public class AccessScope {

    private final EmployeeRepository employeeRepository;

    public static boolean hasAnyRole(Authentication auth, String... roles) {
        if (auth == null) return false;
        return auth.getAuthorities().stream()
            .anyMatch(a -> Arrays.stream(roles).anyMatch(r -> a.getAuthority().equals("ROLE_" + r)));
    }

    /** Accès RH à l'ensemble des collaborateurs. */
    public boolean hasCompanyWideAccess(Authentication auth) {
        return hasAnyRole(auth, "ADMIN", "HR_DIRECTOR", "HR_MANAGER");
    }

    public Optional<Employee> currentEmployee(Authentication auth) {
        return auth == null ? Optional.empty() : employeeRepository.findByUserEmail(auth.getName());
    }

    public boolean isSelf(Authentication auth, Employee target) {
        return target != null && currentEmployee(auth)
            .map(me -> Objects.equals(me.getId(), target.getId()))
            .orElse(false);
    }

    /** Vrai si l'utilisateur est le manager direct de l'employé cible. */
    public boolean isDirectManagerOf(Authentication auth, Employee target) {
        if (target == null || target.getManager() == null) return false;
        return currentEmployee(auth)
            .map(me -> Objects.equals(me.getId(), target.getManager().getId()))
            .orElse(false);
    }

    /** RH ou manager direct : peut agir sur la fiche de l'employé cible. */
    public boolean canManage(Authentication auth, Employee target) {
        return hasCompanyWideAccess(auth) || isDirectManagerOf(auth, target);
    }

    public void requireCanManage(Authentication auth, Employee target) {
        if (!canManage(auth, target)) {
            throw new AccessDeniedException("Cet employé ne fait pas partie de votre équipe.");
        }
    }

    public void requireNotSelf(Authentication auth, Employee target, String message) {
        if (isSelf(auth, target)) {
            throw new AccessDeniedException(message);
        }
    }
}

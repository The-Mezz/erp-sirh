package com.erp.sirh.employee;

import com.erp.sirh.common.ResourceNotFoundException;
import com.erp.sirh.department.Department;
import com.erp.sirh.department.DepartmentRepository;
import com.erp.sirh.department.Position;
import com.erp.sirh.department.PositionRepository;
import com.erp.sirh.security.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class EmployeeService {

    private final EmployeeRepository employeeRepository;
    private final DepartmentRepository departmentRepository;
    private final PositionRepository positionRepository;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;

    @Transactional(readOnly = true)
    public List<EmployeeResponse> getAllEmployees(Long departmentId) {
        List<Employee> list = (departmentId != null)
            ? employeeRepository.findByDepartmentId(departmentId)
            : employeeRepository.findAll();
        return list.stream().map(this::toResponse).toList();
    }

    /** Manager : lui-même + ses subordonnés directs. */
    @Transactional(readOnly = true)
    public List<EmployeeResponse> getSelfAndTeam(String managerEmail, Long departmentId) {
        Employee me = employeeRepository.findByUserEmail(managerEmail).orElse(null);
        if (me == null) {
            return List.of();
        }
        java.util.List<Employee> list = new java.util.ArrayList<>();
        list.add(me);
        list.addAll(employeeRepository.findByManagerId(me.getId()));
        return list.stream()
            .filter(e -> departmentId == null || (e.getDepartment() != null && departmentId.equals(e.getDepartment().getId())))
            .map(this::toResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public Employee getEntity(Long id) {
        return employeeRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Employé introuvable : ID " + id));
    }

    @Transactional(readOnly = true)
    public EmployeeResponse getEmployeeById(Long id) {
        Employee emp = employeeRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Employé introuvable : ID " + id));
        return toResponse(emp);
    }

    @Transactional(readOnly = true)
    public EmployeeResponse getMyProfile(String email) {
        Employee emp = employeeRepository.findByUserEmail(email)
            .orElseThrow(() -> new ResourceNotFoundException("Aucune fiche employé liée au compte : " + email));
        return toResponse(emp);
    }

    @Transactional(readOnly = true)
    public List<EmployeeResponse> getTeamMembers(String managerEmail) {
        Employee manager = employeeRepository.findByUserEmail(managerEmail)
            .orElseThrow(() -> new ResourceNotFoundException("Fiche manager introuvable pour : " + managerEmail));
        return employeeRepository.findByManagerId(manager.getId()).stream()
            .map(this::toResponse)
            .toList();
    }

    @Transactional
    public EmployeeResponse createEmployee(EmployeeRequest request) {
        String matricule = request.matricule().trim().toUpperCase();
        if (employeeRepository.existsByMatricule(matricule)) {
            throw new IllegalArgumentException("Un employé existe déjà avec le matricule : " + matricule);
        }
        if (request.cin() != null && !request.cin().isBlank() && employeeRepository.existsByCin(request.cin().trim())) {
            throw new IllegalArgumentException("Un employé existe déjà avec le CIN : " + request.cin());
        }

        User linkedUser = null;
        if (request.workEmail() != null && !request.workEmail().isBlank()) {
            if (userRepository.existsByEmail(request.workEmail().trim())) {
                throw new IllegalArgumentException("Un compte utilisateur existe déjà avec l'email : " + request.workEmail());
            }
            Set<RoleName> requestedRoles = (request.roles() == null || request.roles().isEmpty())
                ? Set.of(RoleName.ROLE_EMPLOYEE)
                : request.roles();

            Set<Role> roles = requestedRoles.stream()
                .map(rn -> roleRepository.findByName(rn)
                    .orElseThrow(() -> new ResourceNotFoundException("Rôle introuvable : " + rn)))
                .collect(Collectors.toSet());

            String rawPwd = (request.initialPassword() != null && !request.initialPassword().isBlank())
                ? request.initialPassword()
                : "Sirh@2026";

            linkedUser = userRepository.save(User.builder()
                .email(request.workEmail().trim())
                .passwordHash(passwordEncoder.encode(rawPwd))
                .enabled(true)
                .roles(roles)
                .build());
        }

        Employee employee = Employee.builder()
            .matricule(matricule)
            .user(linkedUser)
            .firstName(request.firstName().trim())
            .lastName(request.lastName().trim())
            .cin(request.cin() != null ? request.cin().trim().toUpperCase() : null)
            .dateOfBirth(request.dateOfBirth())
            .gender(request.gender())
            .phone(request.phone())
            .personalEmail(request.personalEmail())
            .address(request.address())
            .hireDate(request.hireDate())
            .status(request.status() != null ? request.status() : EmployeeStatus.ACTIVE)
            .department(resolveDepartment(request.departmentId()))
            .position(resolvePosition(request.positionId()))
            .manager(resolveManager(request.managerId()))
            .cnssNumber(request.cnssNumber())
            .bankRib(request.bankRib())
            .dependents(request.dependents() != null ? request.dependents() : 0)
            .build();

        return toResponse(employeeRepository.save(employee));
    }

    @Transactional
    public EmployeeResponse updateEmployee(Long id, EmployeeRequest request) {
        Employee emp = employeeRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Employé introuvable : ID " + id));

        emp.setMatricule(request.matricule().trim().toUpperCase());
        emp.setFirstName(request.firstName().trim());
        emp.setLastName(request.lastName().trim());
        emp.setCin(request.cin() != null ? request.cin().trim().toUpperCase() : null);
        emp.setDateOfBirth(request.dateOfBirth());
        emp.setGender(request.gender());
        emp.setPhone(request.phone());
        emp.setPersonalEmail(request.personalEmail());
        emp.setAddress(request.address());
        emp.setHireDate(request.hireDate());
        if (request.status() != null) {
            emp.setStatus(request.status());
        }
        emp.setDepartment(resolveDepartment(request.departmentId()));
        emp.setPosition(resolvePosition(request.positionId()));
        emp.setManager(resolveManager(request.managerId()));
        emp.setCnssNumber(request.cnssNumber());
        emp.setBankRib(request.bankRib());
        if (request.dependents() != null) {
            emp.setDependents(request.dependents());
        }

        return toResponse(employeeRepository.save(emp));
    }

    @Transactional
    public void deleteEmployee(Long id) {
        if (!employeeRepository.existsById(id)) {
            throw new ResourceNotFoundException("Employé introuvable : ID " + id);
        }
        employeeRepository.deleteById(id);
    }

    private Department resolveDepartment(Long id) {
        if (id == null) return null;
        return departmentRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Département introuvable : ID " + id));
    }

    private Position resolvePosition(Long id) {
        if (id == null) return null;
        return positionRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Poste introuvable : ID " + id));
    }

    private Employee resolveManager(Long id) {
        if (id == null) return null;
        return employeeRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Manager introuvable : ID " + id));
    }

    private EmployeeResponse toResponse(Employee e) {
        return new EmployeeResponse(
            e.getId(),
            e.getMatricule(),
            e.getUser() != null ? e.getUser().getId() : null,
            e.getUser() != null ? e.getUser().getEmail() : null,
            e.getFirstName(),
            e.getLastName(),
            e.getCin(),
            e.getDateOfBirth(),
            e.getGender(),
            e.getPhone(),
            e.getPersonalEmail(),
            e.getAddress(),
            e.getHireDate(),
            e.getStatus(),
            e.getDepartment() != null ? e.getDepartment().getId() : null,
            e.getDepartment() != null ? e.getDepartment().getName() : null,
            e.getPosition() != null ? e.getPosition().getId() : null,
            e.getPosition() != null ? e.getPosition().getTitle() : null,
            e.getManager() != null ? e.getManager().getId() : null,
            e.getManager() != null ? e.getManager().getFirstName() + " " + e.getManager().getLastName() : null,
            e.getCnssNumber(),
            e.getBankRib(),
            e.getDependents() != null ? e.getDependents() : 0,
            e.getCreatedAt()
        );
    }
}
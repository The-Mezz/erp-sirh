package com.erp.sirh.contract;

import com.erp.sirh.common.ResourceNotFoundException;
import com.erp.sirh.employee.Employee;
import com.erp.sirh.employee.EmployeeRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ContractServiceTest {

    @Mock private ContractRepository contractRepository;
    @Mock private EmployeeRepository employeeRepository;
    @InjectMocks private ContractService contractService;

    private Employee employee;

    @BeforeEach
    void setUp() {
        employee = Employee.builder().id(1L).matricule("EMP-001").firstName("Omar").lastName("Test").build();
    }

    private ContractRequest request(ContractType type, LocalDate start, LocalDate end, ContractStatus status) {
        return new ContractRequest(1L, type, start, end, new BigDecimal("8000.00"), null, status, null, null);
    }

    @Test
    void rejectsEndDateBeforeStartDate() {
        assertThatThrownBy(() -> contractService.createContract(
            request(ContractType.CDD, LocalDate.of(2026, 6, 1), LocalDate.of(2026, 5, 1), null)))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("date de fin");
        verify(contractRepository, never()).save(any());
    }

    @Test
    void nonCdiContractRequiresEndDate() {
        assertThatThrownBy(() -> contractService.createContract(
            request(ContractType.CDD, LocalDate.of(2026, 1, 1), null, null)))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("CDD");
    }

    @Test
    void unknownEmployeeIsRejected() {
        when(employeeRepository.findById(1L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> contractService.createContract(
            request(ContractType.CDI, LocalDate.of(2026, 1, 1), null, null)))
            .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void newActiveContractExpiresThePreviousOne() {
        Contract previous = Contract.builder().id(9L).employee(employee).contractType(ContractType.CDD)
            .baseSalary(new BigDecimal("6000.00")).status(ContractStatus.ACTIVE).build();
        when(employeeRepository.findById(1L)).thenReturn(Optional.of(employee));
        when(contractRepository.findFirstByEmployeeIdAndStatus(1L, ContractStatus.ACTIVE)).thenReturn(Optional.of(previous));
        when(contractRepository.save(any(Contract.class))).thenAnswer(inv -> inv.getArgument(0));

        ContractResponse r = contractService.createContract(
            request(ContractType.CDI, LocalDate.of(2026, 1, 1), null, null));

        assertThat(previous.getStatus()).isEqualTo(ContractStatus.EXPIRED);
        verify(contractRepository).save(previous);
        assertThat(r.status()).isEqualTo(ContractStatus.ACTIVE);
        assertThat(r.workingHoursPerWeek()).isEqualByComparingTo("44.0");
        assertThat(r.employeeFullName()).isEqualTo("Omar Test");
    }

    @Test
    void nonActiveContractDoesNotTouchExistingActiveOne() {
        when(employeeRepository.findById(1L)).thenReturn(Optional.of(employee));
        when(contractRepository.save(any(Contract.class))).thenAnswer(inv -> inv.getArgument(0));

        contractService.createContract(request(ContractType.CDI, LocalDate.of(2027, 1, 1), null, ContractStatus.EXPIRED));

        verify(contractRepository, never()).findFirstByEmployeeIdAndStatus(any(), any());
    }
}

package com.erp.sirh.payroll;

import com.erp.sirh.common.ResourceNotFoundException;
import com.erp.sirh.contract.Contract;
import com.erp.sirh.contract.ContractRepository;
import com.erp.sirh.contract.ContractStatus;
import com.erp.sirh.contract.ContractType;
import com.erp.sirh.employee.Employee;
import com.erp.sirh.employee.EmployeeRepository;
import com.erp.sirh.payroll.PayrollDtos.GeneratePayslipRequest;
import com.erp.sirh.payroll.PayrollDtos.PayslipResponse;
import com.erp.sirh.security.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Tests unitaires du calcul de paie marocain (CNSS, AMO, IR) de {@link PayrollService}.
 * Les montants attendus suivent le barème LF 2025 (inchangé en 2026), calculés à la main.
 */
@ExtendWith(MockitoExtension.class)
class PayrollServiceTest {

    private static final long EMP_ID = 1L;

    @Mock private PayslipRepository payslipRepository;
    @Mock private EmployeeRepository employeeRepository;
    @Mock private ContractRepository contractRepository;
    @Mock private UserRepository userRepository;

    @InjectMocks private PayrollService payrollService;

    private Employee employee;

    @BeforeEach
    void setUp() {
        employee = Employee.builder()
            .id(EMP_ID).matricule("EMP-001").firstName("Omar").lastName("Test")
            .build();
    }

    /** Prépare les mocks pour un employé ayant un contrat actif au salaire de base donné. */
    private void givenActiveContract(String baseSalary) {
        Contract contract = Contract.builder()
            .id(10L).employee(employee).contractType(ContractType.CDI)
            .startDate(LocalDate.of(2024, 1, 1))
            .baseSalary(new BigDecimal(baseSalary))
            .status(ContractStatus.ACTIVE)
            .build();
        when(payslipRepository.findByEmployeeIdAndPeriodMonthAndPeriodYear(EMP_ID, 11, 2026))
            .thenReturn(Optional.empty());
        when(employeeRepository.findById(EMP_ID)).thenReturn(Optional.of(employee));
        when(contractRepository.findFirstByEmployeeIdAndStatus(EMP_ID, ContractStatus.ACTIVE))
            .thenReturn(Optional.of(contract));
        when(userRepository.findByEmail(anyString())).thenReturn(Optional.empty());
        when(payslipRepository.save(any(Payslip.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    private PayslipResponse generate(String bonuses, String overtime, String otherDeductions) {
        GeneratePayslipRequest req = new GeneratePayslipRequest(
            EMP_ID, 11, 2026,
            bonuses == null ? null : new BigDecimal(bonuses),
            overtime == null ? null : new BigDecimal(overtime),
            otherDeductions == null ? null : new BigDecimal(otherDeductions));
        return payrollService.generatePayslip(req, "rh@erp.ma");
    }

    private static BigDecimal bd(String v) {
        return new BigDecimal(v);
    }

    @Nested
    @DisplayName("Calcul complet du bulletin")
    class FullPayslip {

        @Test
        @DisplayName("Salaire 5 000 MAD : CNSS 224, AMO 113, exonéré d'IR, net 4 663")
        void standardSalary() {
            givenActiveContract("5000.00");

            PayslipResponse r = generate(null, null, null);

            assertThat(r.grossSalary()).isEqualByComparingTo("5000.00");
            assertThat(r.cnssDeduction()).isEqualByComparingTo("224.00");
            assertThat(r.amoDeduction()).isEqualByComparingTo("113.00");
            // imposable = 5000 - 224 - 113 - 1750 (35 % frais pro) = 2913 <= 3333.33 -> exonéré
            assertThat(r.irTaxDeduction()).isEqualByComparingTo("0.00");
            assertThat(r.netSalary()).isEqualByComparingTo("4663.00");
            assertThat(r.status()).isEqualTo(PayslipStatus.DRAFT);
        }

        @Test
        @DisplayName("Primes, heures sup et autres retenues sont pris en compte")
        void withBonusesOvertimeAndOtherDeductions() {
            givenActiveContract("10000.00");

            PayslipResponse r = generate("1000.00", "500.00", "200.00");

            assertThat(r.grossSalary()).isEqualByComparingTo("11500.00");
            assertThat(r.cnssDeduction()).isEqualByComparingTo("268.80");
            assertThat(r.amoDeduction()).isEqualByComparingTo("259.90");
            // imposable = 11500 - 268.80 - 259.90 - 2875 (25 %) = 8096.30 -> 8096.30 * 30 % - 1500
            assertThat(r.irTaxDeduction()).isEqualByComparingTo("928.89");
            assertThat(r.otherDeductions()).isEqualByComparingTo("200.00");
            assertThat(r.netSalary()).isEqualByComparingTo("9842.41");
        }

        @Test
        @DisplayName("Petit salaire (3 000 MAD) : exonéré d'IR")
        void lowSalaryIsIrExempt() {
            givenActiveContract("3000.00");

            PayslipResponse r = generate(null, null, null);

            assertThat(r.irTaxDeduction()).isEqualByComparingTo("0.00");
            assertThat(r.netSalary()).isEqualByComparingTo("2797.80");
        }

        @Test
        @DisplayName("Haut salaire (30 000 MAD) : tranche à 37 % et frais pro plafonnés à 2 916.67")
        void highSalaryTopBracket() {
            givenActiveContract("30000.00");

            PayslipResponse r = generate(null, null, null);

            assertThat(r.cnssDeduction()).isEqualByComparingTo("268.80");
            assertThat(r.amoDeduction()).isEqualByComparingTo("678.00");
            // imposable = 30000 - 268.80 - 678 - 2916.67 = 26136.53 -> 26136.53 * 37 % - 2283.33
            assertThat(r.irTaxDeduction()).isEqualByComparingTo("7387.19");
            assertThat(r.netSalary()).isEqualByComparingTo("21666.01");
        }

        @Test
        @DisplayName("Le net ne devient jamais négatif")
        void netIsFlooredAtZero() {
            givenActiveContract("3000.00");

            PayslipResponse r = generate(null, null, "99999.00");

            assertThat(r.netSalary()).isEqualByComparingTo("0.00");
        }
    }

    @Nested
    @DisplayName("CNSS (4,48 % plafonnée à 6 000 MAD)")
    class Cnss {

        @ParameterizedTest(name = "brut {0} -> CNSS {1}")
        @CsvSource({
            "2000.00, 89.60",
            "5999.00, 268.76",
            "6000.00, 268.80",
            "6000.01, 268.80",
            "50000.00, 268.80"
        })
        void cnssIsCappedAtCeiling(String gross, String expectedCnss) {
            givenActiveContract(gross);
            assertThat(generate(null, null, null).cnssDeduction()).isEqualByComparingTo(expectedCnss);
        }
    }

    @Nested
    @DisplayName("AMO (2,26 % sans plafond)")
    class Amo {

        @ParameterizedTest(name = "brut {0} -> AMO {1}")
        @CsvSource({
            "1000.00, 22.60",
            "6000.00, 135.60",
            "20000.00, 452.00",
            "100000.00, 2260.00",
            "3333.33, 75.33"
        })
        void amoHasNoCeiling(String gross, String expectedAmo) {
            givenActiveContract(gross);
            assertThat(generate(null, null, null).amoDeduction()).isEqualByComparingTo(expectedAmo);
        }
    }

    @Nested
    @DisplayName("IR mensuel par tranche")
    class Ir {

        /**
         * Pour viser une tranche précise, on fixe le brut puis on vérifie l'IR calculé.
         * Colonnes : brut, IR attendu, commentaire (revenu imposable).
         */
        @ParameterizedTest(name = "brut {0} -> IR {1} ({2})")
        @CsvSource({
            "3200.00, 0.00, imposable 1864.32 - tranche 0 %",
            "6000.00, 16.23, imposable 3495.60 - tranche 10 %",
            "8000.00, 276.75, imposable 5550.40 - tranche 20 %",
            "10000.00, 601.56, imposable 7005.20 - tranche 30 %",
            "12000.00, 1071.40, imposable 8543.33 - tranche 34 %",
            "20000.00, 3770.81, imposable 16362.53 - tranche 37 %"
        })
        void irFollowsBrackets(String gross, String expectedIr, String comment) {
            givenActiveContract(gross);
            assertThat(generate(null, null, null).irTaxDeduction()).isEqualByComparingTo(expectedIr);
        }

        @Test
        @DisplayName("Net = brut - CNSS - AMO - IR - autres retenues")
        void netIsConsistentWithDeductions() {
            givenActiveContract("8000.00");

            PayslipResponse r = generate("750.00", "250.00", "100.00");

            BigDecimal expectedNet = r.grossSalary()
                .subtract(r.cnssDeduction()).subtract(r.amoDeduction())
                .subtract(r.irTaxDeduction()).subtract(r.otherDeductions());
            assertThat(r.netSalary()).isEqualByComparingTo(expectedNet);
        }
    }

    @Nested
    @DisplayName("Règles de gestion")
    class BusinessRules {

        @Test
        @DisplayName("Refuse un deuxième bulletin sur la même période")
        void rejectsDuplicatePeriod() {
            when(payslipRepository.findByEmployeeIdAndPeriodMonthAndPeriodYear(EMP_ID, 11, 2026))
                .thenReturn(Optional.of(new Payslip()));

            assertThatThrownBy(() -> generate(null, null, null))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("existe déjà");
            verify(payslipRepository, never()).save(any());
        }

        @Test
        @DisplayName("Employé inconnu -> ResourceNotFoundException")
        void unknownEmployee() {
            when(payslipRepository.findByEmployeeIdAndPeriodMonthAndPeriodYear(EMP_ID, 11, 2026))
                .thenReturn(Optional.empty());
            when(employeeRepository.findById(EMP_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> generate(null, null, null))
                .isInstanceOf(ResourceNotFoundException.class);
        }

        @Test
        @DisplayName("Sans contrat actif, pas de bulletin")
        void requiresActiveContract() {
            when(payslipRepository.findByEmployeeIdAndPeriodMonthAndPeriodYear(EMP_ID, 11, 2026))
                .thenReturn(Optional.empty());
            when(employeeRepository.findById(EMP_ID)).thenReturn(Optional.of(employee));
            when(contractRepository.findFirstByEmployeeIdAndStatus(EMP_ID, ContractStatus.ACTIVE))
                .thenReturn(Optional.empty());

            assertThatThrownBy(() -> generate(null, null, null))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Aucun contrat actif");
        }

        @Test
        @DisplayName("Passage à PAID renseigne la date de paiement")
        void markingPaidSetsPaymentDate() {
            Payslip p = Payslip.builder().id(5L).employee(employee).periodMonth(11).periodYear(2026)
                .baseSalary(bd("5000.00")).netSalary(bd("4546.70")).build();
            when(payslipRepository.findById(5L)).thenReturn(Optional.of(p));
            when(payslipRepository.save(any(Payslip.class))).thenAnswer(inv -> inv.getArgument(0));

            PayslipResponse r = payrollService.updateStatus(5L, PayslipStatus.PAID);

            assertThat(r.status()).isEqualTo(PayslipStatus.PAID);
            assertThat(r.paymentDate()).isEqualTo(LocalDate.now());
        }

        @Test
        @DisplayName("Une date de paiement existante n'est pas écrasée")
        void existingPaymentDateIsKept() {
            LocalDate paidOn = LocalDate.of(2026, 10, 31);
            Payslip p = Payslip.builder().id(5L).employee(employee).periodMonth(10).periodYear(2026)
                .baseSalary(bd("5000.00")).netSalary(bd("4546.70")).paymentDate(paidOn).build();
            when(payslipRepository.findById(5L)).thenReturn(Optional.of(p));
            when(payslipRepository.save(any(Payslip.class))).thenAnswer(inv -> inv.getArgument(0));

            assertThat(payrollService.updateStatus(5L, PayslipStatus.PAID).paymentDate()).isEqualTo(paidOn);
        }
    }
}

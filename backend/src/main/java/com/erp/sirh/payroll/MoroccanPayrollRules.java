package com.erp.sirh.payroll;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

/**
 * Règles de paie marocaines (part salariale), en vigueur depuis la Loi de Finances 2025 (inchangées en 2026).
 * <ul>
 *   <li>CNSS : 4,48 % du brut plafonné à 6 000 MAD.</li>
 *   <li>AMO : 2,26 % du brut, sans plafond.</li>
 *   <li>Frais professionnels : 35 % plafonnés à 2 500 MAD/mois si le brut ≤ 6 500 MAD,
 *       sinon 25 % plafonnés à 2 916,67 MAD/mois.</li>
 *   <li>IR : barème mensuel (barème annuel / 12) avec somme à déduire.</li>
 * </ul>
 * Tous les montants sont en {@link BigDecimal} arrondis au centime (HALF_UP).
 * Les réductions pour charges de famille ne sont pas gérées.
 */
public final class MoroccanPayrollRules {

    static final BigDecimal CNSS_RATE = new BigDecimal("0.0448");
    static final BigDecimal CNSS_CEILING = new BigDecimal("6000.00");
    static final BigDecimal AMO_RATE = new BigDecimal("0.0226");

    static final BigDecimal PROF_EXPENSES_THRESHOLD = new BigDecimal("6500.00");
    static final BigDecimal PROF_EXPENSES_LOW_RATE = new BigDecimal("0.35");
    static final BigDecimal PROF_EXPENSES_LOW_CAP = new BigDecimal("2500.00");
    static final BigDecimal PROF_EXPENSES_HIGH_RATE = new BigDecimal("0.25");
    static final BigDecimal PROF_EXPENSES_HIGH_CAP = new BigDecimal("2916.67");

    /** Tranche mensuelle : jusqu'à {@code upTo} (inclus, null = sans limite), taux, somme à déduire. */
    private record IrBracket(BigDecimal upTo, BigDecimal rate, BigDecimal deduction) {}

    private static final List<IrBracket> IR_BRACKETS = List.of(
        new IrBracket(new BigDecimal("3333.33"), BigDecimal.ZERO, BigDecimal.ZERO),
        new IrBracket(new BigDecimal("5000.00"), new BigDecimal("0.10"), new BigDecimal("333.33")),
        new IrBracket(new BigDecimal("6666.67"), new BigDecimal("0.20"), new BigDecimal("833.33")),
        new IrBracket(new BigDecimal("8333.33"), new BigDecimal("0.30"), new BigDecimal("1500.00")),
        new IrBracket(new BigDecimal("15000.00"), new BigDecimal("0.34"), new BigDecimal("1833.33")),
        new IrBracket(null, new BigDecimal("0.37"), new BigDecimal("2283.33"))
    );

    private MoroccanPayrollRules() {}

    public static BigDecimal cnss(BigDecimal gross) {
        return money(gross.min(CNSS_CEILING).multiply(CNSS_RATE));
    }

    public static BigDecimal amo(BigDecimal gross) {
        return money(gross.multiply(AMO_RATE));
    }

    public static BigDecimal professionalExpenses(BigDecimal gross) {
        boolean low = gross.compareTo(PROF_EXPENSES_THRESHOLD) <= 0;
        BigDecimal rate = low ? PROF_EXPENSES_LOW_RATE : PROF_EXPENSES_HIGH_RATE;
        BigDecimal cap = low ? PROF_EXPENSES_LOW_CAP : PROF_EXPENSES_HIGH_CAP;
        return money(gross.multiply(rate).min(cap));
    }

    /** Revenu net imposable = brut - CNSS - AMO - frais professionnels (jamais négatif). */
    public static BigDecimal taxableIncome(BigDecimal gross) {
        return gross.subtract(cnss(gross)).subtract(amo(gross)).subtract(professionalExpenses(gross))
            .max(BigDecimal.ZERO);
    }

    public static BigDecimal monthlyIr(BigDecimal taxable) {
        for (IrBracket b : IR_BRACKETS) {
            if (b.upTo() == null || taxable.compareTo(b.upTo()) <= 0) {
                return money(taxable.multiply(b.rate()).subtract(b.deduction()).max(BigDecimal.ZERO));
            }
        }
        throw new IllegalStateException("Barème IR incomplet");
    }

    private static BigDecimal money(BigDecimal v) {
        return v.setScale(2, RoundingMode.HALF_UP);
    }
}

package com.erp.sirh.leave;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;

/**
 * Décompte des jours de congé en jours ouvrables (Code du travail marocain, art. 231) :
 * tous les jours sauf le dimanche. Les jours fériés ne sont pas déduits automatiquement ;
 * les RH peuvent ajuster le nombre de jours à la baisse.
 */
public final class LeaveDays {

    private static final BigDecimal HALF_DAY = new BigDecimal("0.5");

    private LeaveDays() {}

    public static BigDecimal workingDays(LocalDate start, LocalDate end) {
        long days = start.datesUntil(end.plusDays(1))
            .filter(d -> d.getDayOfWeek() != DayOfWeek.SUNDAY)
            .count();
        return BigDecimal.valueOf(days);
    }

    /**
     * Valide le nombre de jours déclaré par rapport aux dates.
     * Un employé ou un manager peut déclarer le décompte exact ou une demi-journée de moins ;
     * les RH peuvent descendre plus bas (jours fériés) mais jamais dépasser le décompte.
     */
    public static BigDecimal resolve(LocalDate start, LocalDate end, BigDecimal declared, boolean hrAdjustmentAllowed) {
        BigDecimal computed = workingDays(start, end);
        if (computed.signum() == 0) {
            throw new IllegalArgumentException("La période choisie ne contient aucun jour ouvrable");
        }
        if (declared == null) {
            return computed;
        }
        if (declared.signum() <= 0 || declared.remainder(HALF_DAY).signum() != 0) {
            throw new IllegalArgumentException("Le nombre de jours doit être un multiple de 0,5 supérieur à 0");
        }
        if (declared.compareTo(computed) > 0) {
            throw new IllegalArgumentException(
                "Le nombre de jours (" + declared.stripTrailingZeros().toPlainString()
                    + ") dépasse les jours ouvrables de la période (" + computed.toPlainString() + ")");
        }
        BigDecimal minimum = hrAdjustmentAllowed ? HALF_DAY : computed.subtract(HALF_DAY);
        if (declared.compareTo(minimum) < 0) {
            throw new IllegalArgumentException(
                "Le nombre de jours ne correspond pas à la période : " + computed.toPlainString()
                    + " jour(s) ouvrable(s) du " + start + " au " + end);
        }
        return declared;
    }
}

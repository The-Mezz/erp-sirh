package com.erp.sirh.attendance;

import com.erp.sirh.attendance.AttendanceDtos.AttendanceResponse;
import com.erp.sirh.attendance.AttendanceDtos.ManualAttendanceRequest;
import com.erp.sirh.common.ResourceNotFoundException;
import com.erp.sirh.employee.Employee;
import com.erp.sirh.employee.EmployeeRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AttendanceServiceTest {

    private static final LocalDate DAY = LocalDate.of(2026, 12, 1);

    @Mock private AttendanceRepository attendanceRepository;
    @Mock private EmployeeRepository employeeRepository;
    @InjectMocks private AttendanceService attendanceService;

    private Employee employee;

    @BeforeEach
    void setUp() {
        employee = Employee.builder().id(1L).matricule("EMP-001").firstName("Omar").lastName("Test").build();
    }

    private AttendanceResponse record(LocalTime in, LocalTime out, AttendanceStatus status) {
        when(employeeRepository.findById(1L)).thenReturn(Optional.of(employee));
        when(attendanceRepository.findByEmployeeIdAndWorkDate(1L, DAY)).thenReturn(Optional.empty());
        when(attendanceRepository.save(any(Attendance.class))).thenAnswer(inv -> inv.getArgument(0));
        return attendanceService.recordManual(new ManualAttendanceRequest(1L, DAY, in, out, status, null));
    }

    @Test
    void standardDayHasNoOvertime() {
        AttendanceResponse r = record(LocalTime.of(9, 0), LocalTime.of(17, 0), null);
        assertThat(r.workedHours()).isEqualByComparingTo("8.00");
        assertThat(r.overtimeHours()).isEqualByComparingTo("0");
        assertThat(r.status()).isEqualTo(AttendanceStatus.PRESENT);
    }

    @Test
    void hoursBeyondEightAreOvertime() {
        AttendanceResponse r = record(LocalTime.of(8, 0), LocalTime.of(18, 30), null);
        assertThat(r.workedHours()).isEqualByComparingTo("10.50");
        assertThat(r.overtimeHours()).isEqualByComparingTo("2.50");
    }

    @Test
    void partialMinutesAreRoundedToTwoDecimals() {
        AttendanceResponse r = record(LocalTime.of(9, 0), LocalTime.of(9, 20), AttendanceStatus.LATE);
        assertThat(r.workedHours()).isEqualByComparingTo("0.33");
        assertThat(r.status()).isEqualTo(AttendanceStatus.LATE);
    }

    @Test
    void missingOrInvertedTimesGiveZeroHours() {
        assertThat(record(LocalTime.of(9, 0), null, null).workedHours()).isEqualByComparingTo("0");
        assertThat(record(LocalTime.of(17, 0), LocalTime.of(9, 0), null).workedHours()).isEqualByComparingTo("0");
    }

    @Test
    void unknownEmployeeIsRejected() {
        when(employeeRepository.findById(anyLong())).thenReturn(Optional.empty());
        assertThatThrownBy(() -> attendanceService.recordManual(
            new ManualAttendanceRequest(99L, DAY, LocalTime.NOON, null, null, null)))
            .isInstanceOf(ResourceNotFoundException.class);
    }
}

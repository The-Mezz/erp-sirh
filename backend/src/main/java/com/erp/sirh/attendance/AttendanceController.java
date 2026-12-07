package com.erp.sirh.attendance;

import com.erp.sirh.attendance.AttendanceDtos.*;
import jakarta.validation.Valid;
import com.erp.sirh.security.AccessScope;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/attendances")
@RequiredArgsConstructor
public class AttendanceController {

    private final AttendanceService attendanceService;
    private final AccessScope accessScope;

    @PostMapping("/check-in")
    public ResponseEntity<AttendanceResponse> checkIn(
        Authentication auth,
        @RequestBody(required = false) CheckInRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(attendanceService.checkIn(auth, request));
    }

    @PostMapping("/check-out")
    public ResponseEntity<AttendanceResponse> checkOut(
        Authentication auth,
        @RequestBody(required = false) CheckOutRequest request
    ) {
        return ResponseEntity.ok(attendanceService.checkOut(auth, request));
    }

    @GetMapping("/me")
    public List<AttendanceResponse> getMyAttendances(Authentication auth) {
        return attendanceService.getMyAttendances(auth.getName());
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'HR_DIRECTOR', 'HR_MANAGER', 'MANAGER')")
    public List<AttendanceResponse> getByDate(
        Authentication auth,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date
    ) {
        return accessScope.hasCompanyWideAccess(auth)
            ? attendanceService.getAttendancesByDate(date)
            : attendanceService.getTeamAttendancesByDate(auth.getName(), date);
    }

    @PostMapping("/manual")
    @PreAuthorize("hasAnyRole('ADMIN', 'HR_DIRECTOR', 'HR_MANAGER')")
    public ResponseEntity<AttendanceResponse> recordManual(@Valid @RequestBody ManualAttendanceRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(attendanceService.recordManual(request));
    }
}
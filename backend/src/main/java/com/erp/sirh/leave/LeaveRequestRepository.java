package com.erp.sirh.leave;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;

public interface LeaveRequestRepository extends JpaRepository<LeaveRequest, Long> {
    List<LeaveRequest> findByEmployeeIdOrderByCreatedAtDesc(Long employeeId);
    List<LeaveRequest> findByEmployeeManagerIdAndStatusOrderByCreatedAtDesc(Long managerId, LeaveStatus status);
    List<LeaveRequest> findByStatusOrderByCreatedAtDesc(LeaveStatus status);
    List<LeaveRequest> findByEmployeeManagerIdOrderByCreatedAtDesc(Long managerId);

    /** Demandes actives de l'employé qui chevauchent la période [start, end]. */
    @Query("""
        select count(lr) > 0 from LeaveRequest lr
        where lr.employee.id = :employeeId
          and lr.status in :statuses
          and lr.startDate <= :end
          and lr.endDate >= :start
        """)
    boolean existsOverlapping(
        @Param("employeeId") Long employeeId,
        @Param("start") LocalDate start,
        @Param("end") LocalDate end,
        @Param("statuses") Collection<LeaveStatus> statuses
    );
}
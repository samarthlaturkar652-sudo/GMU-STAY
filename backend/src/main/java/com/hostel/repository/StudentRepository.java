package com.hostel.repository;

import com.hostel.entity.Student;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface StudentRepository extends JpaRepository<Student, Long> {
    Optional<Student> findByUsn(String usn);
    Optional<Student> findByEmail(String email);
    Page<Student> findByFullNameContainingIgnoreCaseOrUsnContainingIgnoreCase(
        String fullName,
        String usn,
        Pageable pageable
    );
}

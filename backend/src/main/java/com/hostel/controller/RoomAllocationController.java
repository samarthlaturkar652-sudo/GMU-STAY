package com.hostel.controller;

import com.hostel.dto.AllocationRequestDto;
import com.hostel.entity.Room;
import com.hostel.entity.Student;
import com.hostel.service.RoomAllocationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/allocations")
public class RoomAllocationController {
    private final RoomAllocationService allocationService;

    public RoomAllocationController(RoomAllocationService allocationService) {
        this.allocationService = allocationService;
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Student> allocate(@Valid @RequestBody AllocationRequestDto request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(allocationService.allocateRoom(request));
    }

    @GetMapping("/available-rooms")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<Room>> getAvailableRooms() {
        return ResponseEntity.ok(allocationService.findAvailableRooms());
    }
}

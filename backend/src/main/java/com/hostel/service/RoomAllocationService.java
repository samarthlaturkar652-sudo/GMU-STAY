package com.hostel.service;

import com.hostel.dto.AllocationRequestDto;
import com.hostel.entity.Room;
import com.hostel.entity.Student;
import com.hostel.exception.ResourceConflictException;
import com.hostel.exception.ResourceNotFoundException;
import com.hostel.repository.RoomRepository;
import com.hostel.repository.StudentRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.concurrent.locks.ReentrantLock;

@Service
public class RoomAllocationService {
    private final RoomRepository roomRepository;
    private final StudentRepository studentRepository;
    private final ReentrantLock allocationLock = new ReentrantLock(true);

    public RoomAllocationService(RoomRepository roomRepository, StudentRepository studentRepository) {
        this.roomRepository = roomRepository;
        this.studentRepository = studentRepository;
    }

    @Transactional
    public Student allocateRoom(AllocationRequestDto request) {
        allocationLock.lock();
        try {
            Student student = studentRepository.findById(request.getStudentId())
                .orElseThrow(() -> new ResourceNotFoundException("Student not found"));
            Room targetRoom = roomRepository.findById(request.getRoomId())
                .orElseThrow(() -> new ResourceNotFoundException("Room not found"));

            if ("Maintenance".equals(targetRoom.getStatus())) {
                throw new ResourceConflictException("Room is under maintenance.");
            }
            if (targetRoom.getAvailableBeds() <= 0) {
                throw new ResourceConflictException("Room is already at full capacity.");
            }

            if (student.getRoom() != null) {
                Room previousRoom = student.getRoom();
                previousRoom.setOccupiedBeds(Math.max(0, previousRoom.getOccupiedBeds() - 1));
                previousRoom.recalculateStatus();
                roomRepository.save(previousRoom);
            }

            targetRoom.setOccupiedBeds(targetRoom.getOccupiedBeds() + 1);
            targetRoom.recalculateStatus();
            roomRepository.save(targetRoom);

            student.setRoom(targetRoom);
            return studentRepository.save(student);
        } finally {
            allocationLock.unlock();
        }
    }

    public List<Room> findAvailableRooms() {
        return roomRepository.findAll().stream()
            .filter(r -> r.getAvailableBeds() > 0 && !"Maintenance".equals(r.getStatus()))
            .toList();
    }
}

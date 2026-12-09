package com.hostel.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "rooms")
public class Room extends BaseEntity {
    @Column(name = "room_number", nullable = false, unique = true)
    private String roomNumber;

    @Column(name = "building_block", nullable = false)
    private String buildingBlock;

    @Column(nullable = false)
    private Integer floor;

    @Column(name = "room_type", nullable = false)
    private String roomType;

    @Column(name = "total_capacity", nullable = false)
    private Integer totalCapacity;

    @Column(name = "occupied_beds", nullable = false)
    private Integer occupiedBeds = 0;

    @Column(name = "monthly_fee", nullable = false)
    private Integer monthlyFee;

    @Column(nullable = false)
    private String status = "Available";

    public Room() {}

    public int getAvailableBeds() {
        return Math.max(0, totalCapacity - occupiedBeds);
    }

    public void recalculateStatus() {
        if ("Maintenance".equals(status) && occupiedBeds == 0) return;
        if (occupiedBeds <= 0) status = "Available";
        else if (occupiedBeds >= totalCapacity) status = "Full";
        else status = "Partially Occupied";
    }

    public String getRoomNumber() { return roomNumber; }
    public void setRoomNumber(String roomNumber) { this.roomNumber = roomNumber; }
    public String getBuildingBlock() { return buildingBlock; }
    public void setBuildingBlock(String buildingBlock) { this.buildingBlock = buildingBlock; }
    public Integer getFloor() { return floor; }
    public void setFloor(Integer floor) { this.floor = floor; }
    public String getRoomType() { return roomType; }
    public void setRoomType(String roomType) { this.roomType = roomType; }
    public Integer getTotalCapacity() { return totalCapacity; }
    public void setTotalCapacity(Integer totalCapacity) { this.totalCapacity = totalCapacity; }
    public Integer getOccupiedBeds() { return occupiedBeds; }
    public void setOccupiedBeds(Integer occupiedBeds) { this.occupiedBeds = occupiedBeds; }
    public Integer getMonthlyFee() { return monthlyFee; }
    public void setMonthlyFee(Integer monthlyFee) { this.monthlyFee = monthlyFee; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}

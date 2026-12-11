export type UserRole = 'ADMIN' | 'STUDENT';

export interface AuthProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  studentId: number | null;
}

export interface Room {
  id: number;
  roomNumber: string;
  buildingBlock: string;
  floor: number;
  roomType: 'Single Sharing' | 'Double Sharing' | 'Triple Sharing' | 'Four Sharing';
  totalCapacity: number;
  occupiedBeds: number;
  availableBeds: number;
  monthlyFee: number;
  status: 'Available' | 'Partially Occupied' | 'Full' | 'Maintenance';
  createdAt: string;
}

export interface Student {
  id: number;
  userId: number | null;
  fullName: string;
  usn: string;
  email: string;
  phone: string;
  gender: 'Male' | 'Female' | 'Other';
  department: string;
  semester: number;
  guardianName: string;
  guardianPhone: string;
  address: string;
  admissionDate: string;
  roomId: number | null;
  roomNumber?: string | null;
  buildingBlock?: string | null;
  roomType?: string | null;
  monthlyFee?: number | null;
  totalFeeBilled?: number;
  totalFeePaid?: number;
  feeBalance?: number;
  createdAt: string;
}

export interface RoomAllocation {
  id: number;
  studentId: number;
  studentName: string;
  studentUsn: string;
  roomId: number;
  roomNumber: string;
  buildingBlock: string;
  checkInDate: string;
  checkOutDate: string | null;
  status: 'Active' | 'Transferred' | 'Checked Out';
  remarks: string | null;
  createdAt: string;
}

export interface FeePayment {
  id: number;
  studentId: number;
  studentName: string;
  studentUsn: string;
  roomNumber: string | null;
  billingMonth: string;
  amount: number;
  paidAmount: number;
  balanceAmount: number;
  paymentDate: string;
  paymentMethod: 'UPI' | 'Net Banking' | 'Debit/Credit Card' | 'Cash' | 'Bank Transfer';
  transactionRef: string;
  status: 'Paid' | 'Pending' | 'Partial';
  notes: string | null;
  createdAt: string;
}

export type ComplaintCategory =
  | 'Electricity'
  | 'Water supply'
  | 'Cleaning'
  | 'Internet'
  | 'Room maintenance'
  | 'Food'
  | 'Other';

export interface Complaint {
  id: number;
  studentId: number;
  studentName: string;
  studentUsn: string;
  roomId: number | null;
  roomNumber: string | null;
  category: ComplaintCategory;
  title: string;
  description: string;
  priority: 'Low' | 'Medium' | 'High';
  status: 'Pending' | 'In Progress' | 'Resolved';
  assignedTo: string | null;
  resolutionNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Visitor {
  id: number;
  visitorName: string;
  visitorPhone: string;
  studentId: number;
  studentName: string;
  studentUsn: string;
  roomNumber: string | null;
  purpose: string;
  entryTime: string;
  exitTime: string | null;
  approvalStatus: 'Pending' | 'Approved' | 'Rejected' | 'Checked Out';
  createdAt: string;
}

export interface AttendanceRecord {
  id: number;
  studentId: number;
  studentName: string;
  studentUsn: string;
  roomNumber: string | null;
  date: string;
  entryTime: string | null;
  exitTime: string | null;
  status: 'Present' | 'Out on Pass' | 'Late Entry' | 'Absent';
  remarks: string | null;
  createdAt: string;
}

export interface Notice {
  id: number;
  title: string;
  content: string;
  category: 'General' | 'Maintenance' | 'Fee Reminder' | 'Mess & Dining' | 'Security';
  postedBy: string;
  isPinned: boolean;
  createdAt: string;
}

export interface AdminDashboardData {
  kpis: {
    totalStudents: number;
    totalRooms: number;
    occupiedRooms: number;
    availableRooms: number;
    totalCapacity: number;
    occupiedBeds: number;
    totalFeeCollected: number;
    pendingFees: number;
    activeComplaints: number;
    visitorsToday: number;
  };
  recentStudents: Student[];
  occupancyByBlock: {
    block: string;
    occupied: number;
    available: number;
    capacity: number;
  }[];
  monthlyFeeCollection: {
    month: string;
    collected: number;
    pending: number;
  }[];
  recentComplaints: Complaint[];
}

export type DayOfWeek =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday'
  | 'Sunday';

export type MealType = 'Breakfast' | 'Lunch' | 'Evening Snacks' | 'Dinner';

export interface MessMenuMeal {
  id: number;
  dayOfWeek: DayOfWeek;
  mealType: MealType;
  items: string;
  servingStart: string;
  servingEnd: string;
  dietaryNote: string | null;
  specialNote: string | null;
  averageRating: number;
  ratingCount: number;
  myRating?: {
    id: number;
    rating: number;
    feedback: string | null;
    ratingDate: string;
  } | null;
  updatedAt: string;
}

export interface MealRatingRecord {
  id: number;
  mealId: number;
  dayOfWeek: string;
  mealType: string;
  items: string;
  studentId: number;
  studentName: string;
  studentUsn: string;
  roomNumber: string | null;
  ratingDate: string;
  rating: number;
  feedback: string | null;
  createdAt: string;
}

export type LostItemCategory =
  | 'Electronics'
  | 'ID / Documents'
  | 'Keys & Wallet'
  | 'Books & Stationery'
  | 'Clothing & Accessories'
  | 'Cash / Valuables'
  | 'Other';

export type LostItemStatus = 'Reported' | 'Searching' | 'Found' | 'Returned';

export interface LostItemRecord {
  id: number;
  studentId: number;
  studentName: string;
  studentUsn: string;
  roomId: number | null;
  roomNumber: string | null;
  itemName: string;
  category: LostItemCategory;
  description: string;
  lastSeenLocation: string;
  lostDate: string;
  status: LostItemStatus;
  foundLocation: string | null;
  wardenRemarks: string | null;
  createdAt: string;
  updatedAt: string;
}

export type FoodDeliveryPlatform =
  | 'Swiggy'
  | 'Zomato'
  | 'Dominos'
  | 'Blinkit / Instamart'
  | 'Local Restaurant'
  | 'Other';

export type FoodDeliveryStatus =
  | 'Ordered'
  | 'Arrived at Gate'
  | 'Out for Room Delivery'
  | 'Delivered to Room'
  | 'Cancelled';

export interface FoodDeliveryRecord {
  id: number;
  studentId: number;
  studentName: string;
  studentUsn: string;
  studentPhone: string;
  roomId: number | null;
  roomNumber: string | null;
  buildingBlock: string | null;
  platform: FoodDeliveryPlatform;
  restaurantName: string;
  orderReference: string;
  itemsSummary: string;
  expectedTime: string;
  deliveryPersonContact: string | null;
  paymentMode: 'Prepaid' | 'Cash on Delivery';
  deliveryInstructions: string | null;
  status: FoodDeliveryStatus;
  securityGuardName: string | null;
  gateReceivedAt: string | null;
  deliveredAt: string | null;
  securityNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudentPortalData {
  student: Student | null;
  room: Room | null;
  payments: FeePayment[];
  feeSummary: {
    totalBilled: number;
    totalPaid: number;
    pendingAmount: number;
    monthlyFee: number;
  };
  complaints: Complaint[];
  notices: Notice[];
  attendance: AttendanceRecord[];
  messMenu: MessMenuMeal[];
  lostItems: LostItemRecord[];
  foodDeliveries: FoodDeliveryRecord[];
  availablePreviewStudents?: { id: number; fullName: string; usn: string }[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
}

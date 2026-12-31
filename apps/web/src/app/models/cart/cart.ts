import type { BookingResponseDto } from "@/app/models/booking/booking";
import type { EqModelResponseDto } from "@/app/models/equipment/equipment";

export interface CartItemDto {
  id: number;
  eqModelId: number;
  quantity: number;
  selectedItemIds: number[];
  model: EqModelResponseDto;
}

export interface CartDetailsDto {
  reason: string;
  startTime: string | null;
  endTime: string | null;
  comment: string | null;
}

export interface CartResponseDto extends CartDetailsDto {
  id: number;
  editingBookingId: number | null;
  editingBookingRevision?: number | null;
  revision?: number;
  updatedAt: string;
  items: CartItemDto[];
}

export interface UpdateCartDetailsDto {
  reason?: string;
  startTime?: string | null;
  endTime?: string | null;
  comment?: string | null;
}

export interface CartEquipmentConflict {
  bookingId: number;
  userName: string;
  telegramUsername: string | null;
  startTime: string;
  endTime: string;
  status: string;
}

export interface CartEquipmentOption {
  id: number;
  inventoryNumber: string;
  operable: boolean;
  available: boolean | null;
  archived?: boolean;
  conflicts?: CartEquipmentConflict[];
}

export interface CartItemSelectionInputDto {
  eqModelId: number;
  selectedItemIds: number[];
}

export interface ApplySelectionsToCartInputDto {
  selections: CartItemSelectionInputDto[];
  replaceCart?: boolean;
  startTime?: string | null;
  endTime?: string | null;
  reason?: string | null;
  expectedCartRevision?: number | null;
}

export interface CreateBookingFromCartResponseDto extends BookingResponseDto {}

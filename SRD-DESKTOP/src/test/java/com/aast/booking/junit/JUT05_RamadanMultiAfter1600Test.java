package com.aast.booking.junit;

import com.aast.booking.employee.BookingValidator;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;

public class JUT05_RamadanMultiAfter1600Test {

    @Test
    void validateStep1_ramadanMultiAfter1600_returnsError() {
        String result = BookingValidator.validateStep1(
                "multi",
                LocalDate.now().plusDays(2),
                "14:00",
                "16:30",
                "فعالية رمضانية",
                "60",
                24,
                true
        );
        assertEquals("عفواً، أقصى وقت للحجز في رمضان للقاعات متعددة الأغراض هو الساعة 4:00 مساءً", result);
    }
}

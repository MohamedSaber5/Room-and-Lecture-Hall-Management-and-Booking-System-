package com.aast.booking.junit;

import com.aast.booking.employee.BookingValidator;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertNull;

public class JUT01_ValidEmployeeBookingTest {

    @Test
    void validateStep1_validEmployeeBooking_returnsNull() {
        LocalDate futureDate = LocalDate.now().plusDays(2);
        String result = BookingValidator.validateStep1(
                "lecture",
                futureDate,
                "10:30",
                "12:10",
                "محاضرة هندسة البرمجيات",
                "50",
                24,
                false
        );
        assertNull(result, "Valid employee booking >= 24h should return null (no error)");
    }
}

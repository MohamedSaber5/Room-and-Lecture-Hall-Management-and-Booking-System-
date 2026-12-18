package com.aast.booking.junit;

import com.aast.booking.employee.BookingValidator;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;

public class JUT03_NonNumericCapacityTest {

    @Test
    void validateStep1_nonNumericCapacity_returnsError() {
        String result = BookingValidator.validateStep1(
                "lecture",
                LocalDate.now().plusDays(2),
                "10:30",
                "12:10",
                "محاضرة",
                "abc",
                24,
                false
        );
        assertEquals("السعة المطلوبة يجب أن تحتوي على أرقام فقط", result);
    }

    @Test
    void validateStep1_negativeCapacity_returnsError() {
        String result = BookingValidator.validateStep1(
                "lecture",
                LocalDate.now().plusDays(2),
                "10:30",
                "12:10",
                "محاضرة",
                "-5",
                24,
                false
        );
        assertEquals("السعة المطلوبة يجب أن تحتوي على أرقام فقط", result);
    }
}

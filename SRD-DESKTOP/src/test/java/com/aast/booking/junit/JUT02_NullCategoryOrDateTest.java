package com.aast.booking.junit;

import com.aast.booking.employee.BookingValidator;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

public class JUT02_NullCategoryOrDateTest {

    @Test
    void validateStep1_nullCategory_returnsError() {
        String result = BookingValidator.validateStep1(
                null,
                LocalDate.now().plusDays(2),
                "10:30",
                "12:10",
                "محاضرة",
                "40",
                24,
                false
        );
        assertNotNull(result);
        assertEquals("يرجى اختيار نوع القاعة أولاً", result);
    }

    @Test
    void validateStep1_nullDate_returnsError() {
        String result = BookingValidator.validateStep1(
                "lecture",
                null,
                "10:30",
                "12:10",
                "محاضرة",
                "40",
                24,
                false
        );
        assertNotNull(result);
        assertEquals("يرجى اختيار تاريخ الحجز", result);
    }
}

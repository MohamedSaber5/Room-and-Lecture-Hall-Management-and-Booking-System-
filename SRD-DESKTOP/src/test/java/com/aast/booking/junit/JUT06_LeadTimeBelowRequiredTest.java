package com.aast.booking.junit;

import com.aast.booking.employee.BookingValidator;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertNotNull;

public class JUT06_LeadTimeBelowRequiredTest {

    @Test
    void validateStep1_leadTimeBelow24Hours_returnsError() {
        String result = BookingValidator.validateStep1(
                "lecture",
                LocalDate.now(),
                "00:01",
                "02:00",
                "محاضرة عاجلة",
                "30",
                24,
                false
        );
        assertNotNull(result);
        assertTrue(result.contains("24 ساعة"), "Should enforce minimum 24-hour lead time");
    }
}

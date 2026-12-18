package com.aast.booking.junit;

import com.aast.booking.employee.BookingValidator;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;

public class JUT04_EndTimeBeforeOrEqualStartTest {

    @Test
    void validateStep1_endTimeEqualStart_returnsError() {
        String result = BookingValidator.validateStep1(
                "multi",
                LocalDate.now().plusDays(2),
                "14:00",
                "14:00",
                "ندوة",
                "30",
                24,
                false
        );
        assertEquals("وقت النهاية يجب أن يكون بعد وقت البداية", result);
    }

    @Test
    void validateStep1_endTimeBeforeStart_returnsError() {
        String result = BookingValidator.validateStep1(
                "multi",
                LocalDate.now().plusDays(2),
                "14:00",
                "13:00",
                "ندوة",
                "30",
                24,
                false
        );
        assertEquals("وقت النهاية يجب أن يكون بعد وقت البداية", result);
    }
}

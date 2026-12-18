package com.aast.booking.junit;

import com.aast.booking.employee.BookingValidator;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertThrows;

public class JUT09_MalformedTimeFormatExceptionTest {

    @Test
    void validateStep1_malformedTimeFormat_throwsNumberFormatException() {
        assertThrows(NumberFormatException.class, () ->
                BookingValidator.validateStep1(
                        "lecture",
                        LocalDate.now().plusDays(2),
                        "aa:bb",
                        "12:10",
                        "محاضرة",
                        "40",
                        24,
                        false
                )
        );
    }
}

package com.aast.booking.junit;

import com.aast.booking.patterns.strategy.RamadanAvailabilityStrategy;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class JUT10_RamadanStrategy1600LimitTest {

    @Test
    void ramadanStrategy_isValidTimeRange_enforces1600Limit() {
        RamadanAvailabilityStrategy strategy = new RamadanAvailabilityStrategy();

        assertTrue(strategy.isValidTimeRange("10:00", "16:00"), "16:00 should be allowed in Ramadan mode");
        assertFalse(strategy.isValidTimeRange("10:00", "16:30"), "16:30 should be rejected in Ramadan mode");
        assertEquals(16, strategy.getMultiPurposeMaxHour());
    }
}

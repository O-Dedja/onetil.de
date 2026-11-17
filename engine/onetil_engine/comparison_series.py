"""The three independently refreshed forecast labs and their evaluation scales."""
SERIES = {
    "demand": {"name": "German electricity demand", "sourceFile": "germany-daily-demand", "artifact": "forecast-comparison", "seasonLength": 7},
    "wind": {"name": "German wind-power generation", "sourceFile": "germany-daily-wind", "artifact": "forecast-wind", "seasonLength": 7},
    "bitcoin": {"name": "Bitcoin daily dollar closing price", "sourceFile": "bitcoin-usd-close", "artifact": "forecast-bitcoin", "seasonLength": 1},
}

from unittest.mock import MagicMock, patch

from onetil_engine.acquisition.nile import NileWaterLevelSource


@patch("onetil_engine.acquisition.nile.urllib.request.urlopen")
def test_parses_documented_annual_years(mock_urlopen):
    response = MagicMock()
    response.read.return_value = b"622,1157\n623,1088\ninvalid,row\n"
    response.__enter__.return_value = response
    response.__exit__.return_value = False
    mock_urlopen.return_value = response

    raw = NileWaterLevelSource().fetch()

    assert [(point.date, point.value) for point in raw.observations] == [
        ("0622-01-01", 1157.0),
        ("0623-01-01", 1088.0),
    ]
    assert raw.provenance.frequency == "annual"

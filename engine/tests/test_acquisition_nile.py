from unittest.mock import MagicMock, patch

from onetil_engine.acquisition.nile import NileWaterLevelSource


@patch("onetil_engine.acquisition.nile.urllib.request.urlopen")
def test_parses_indexed_monthly_values(mock_urlopen):
    response = MagicMock()
    response.read.return_value = b"1,100\n2,125.5\ninvalid,row\n"
    response.__enter__.return_value = response
    response.__exit__.return_value = False
    mock_urlopen.return_value = response

    raw = NileWaterLevelSource().fetch()

    assert [(point.date, point.value) for point in raw.observations] == [
        ("1900-01-01", 100.0),
        ("1900-02-01", 125.5),
    ]
    assert raw.provenance.frequency == "monthly"

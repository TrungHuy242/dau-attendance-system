"""Test kiểm tra cơ chế bắt và chuẩn hóa định dạng lỗi."""


def test_404_not_found_format(client):
    """Khi gọi một route không tồn tại, phải trả về format JSON chuẩn {code, message, details}."""
    response = client.get("/api/route-khong-he-ton-tai")
    assert response.status_code == 404

    data = response.json()
    assert data["code"] == "NOT_FOUND"
    assert "message" in data
    assert isinstance(data["details"], dict)

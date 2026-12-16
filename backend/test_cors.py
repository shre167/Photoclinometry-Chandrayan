"""
Automated CORS configuration test for MoonTrace backend.
Tests that the CORS middleware correctly allows preview and production Vercel domains.
"""

import re
from app.main import app, cors_origin_regex

def test_cors_origins():
    """Test that CORS regex matches expected origins."""
    
    test_cases = [
        # (origin, should_match)
        ("https://photoclinometry-chandrayan.vercel.app", True),  # Production
        ("https://photoclinometry-chandrayan-pmzq7in5g-shreya-samals-projects.vercel.app", True),  # Preview
        ("https://photoclinometry-chandrayan-abc123-shreya-samals-projects.vercel.app", True),  # Another preview
        ("https://evil-domain.com", False),  # Should NOT match
        ("https://photoclinometry-chandrayan-invalid.vercel.app", False),  # Missing team
        ("https://photoclinometry-chandrayan-pmzq7in5g-wrong-team.vercel.app", False),  # Wrong team
        ("http://localhost:5173", False),  # Localhost handled by allow_origins list
    ]
    
    print("CORS Regex Pattern Test")
    print("=" * 60)
    print(f"Pattern: {cors_origin_regex}\n")
    
    all_passed = True
    for origin, should_match in test_cases:
        matches = bool(re.fullmatch(cors_origin_regex, origin))
        status = "✓ PASS" if matches == should_match else "✗ FAIL"
        
        if matches != should_match:
            all_passed = False
        
        print(f"{status}: {origin}")
        print(f"      Expected: {should_match}, Got: {matches}\n")
    
    print("=" * 60)
    if all_passed:
        print("✓ All CORS regex tests PASSED")
    else:
        print("✗ Some CORS tests FAILED")
    
    return all_passed

if __name__ == "__main__":
    test_cors_origins()

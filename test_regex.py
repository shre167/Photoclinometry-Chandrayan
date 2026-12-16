import re

# The actual frontend origin from Vercel preview
test_origin = "https://photoclinometry-chandrayan-pmzq7in5g-shreya-samals-projects.vercel.app"
prod_origin = "https://photoclinometry-chandrayan.vercel.app"

# NEW UNIFIED REGEX PATTERN
# Matches BOTH production and preview domains in one pattern
new_pattern = (
    r"https://(photoclinometry-chandrayan\.vercel\.app|"
    r"photoclinometry-chandrayan-[a-z0-9]+-shreya-samals-projects\.vercel\.app)"
)

print("Testing NEW unified CORS regex pattern:\n")
print(f"Test Origin 1 (Preview): {test_origin}")
print(f"Test Origin 2 (Production): {prod_origin}\n")

print("NEW Unified Pattern:")
print(f"  Pattern: {new_pattern}")
print(f"  Matches preview: {bool(re.fullmatch(new_pattern, test_origin))}")
print(f"  Matches prod: {bool(re.fullmatch(new_pattern, prod_origin))}\n")

# Test with wrong domains (should fail)
wrong_origins = [
    "https://evil-domain.com",
    "https://photoclinometry-chandrayan-invalid.vercel.app",  # Missing -shreya-samals-projects
    "https://photoclinometry-chandrayan-pmzq7in5g-wrong-team.vercel.app",  # Wrong team
]

print("Security check - should NOT match:")
for wrong in wrong_origins:
    matches = bool(re.fullmatch(new_pattern, wrong))
    print(f"  {wrong}: {matches}")


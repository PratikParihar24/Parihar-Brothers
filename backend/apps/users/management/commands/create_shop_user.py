import getpass
from django.core.management.base import BaseCommand, CommandError
from apps.users.models import User, validate_pin_format


class Command(BaseCommand):
    help = "Safely create or update a Parihar Brothers application user (with masked PIN entry)."

    def add_arguments(self, parser):
        parser.add_argument("--username", type=str, help="Unique username (e.g. pratik, staff1)")
        parser.add_argument("--name", type=str, help="Full display name (e.g. Pratik Parihar)")
        parser.add_argument(
            "--role",
            type=str,
            choices=["owner", "manager", "staff"],
            default="staff",
            help="Application role (owner, manager, staff)",
        )
        parser.add_argument(
            "--admin-access",
            action="store_true",
            help="Grant Django Admin access (is_staff=True)",
        )
        parser.add_argument(
            "--superuser",
            action="store_true",
            help="Grant Django Superuser privileges (for Pratik only)",
        )

    def handle(self, *args, **options):
        username = options.get("username")
        full_name = options.get("name")
        role = options.get("role") or "staff"
        is_staff = options.get("admin_access") or False
        is_superuser = options.get("superuser") or False

        if is_superuser:
            is_staff = True

        self.stdout.write(self.style.MIGRATE_HEADING("=== Parihar Brothers: Create Shop User ==="))

        if not username:
            username = input("Username: ").strip()
        if not username:
            raise CommandError("Username cannot be empty.")

        if not full_name:
            full_name = input("Full Name: ").strip()
        if not full_name:
            raise CommandError("Full name cannot be empty.")

        # Interactive masked PIN entry
        pin = None
        while True:
            pin = getpass.getpass("Enter 4-digit PIN: ").strip()
            try:
                validate_pin_format(pin)
            except Exception as e:
                self.stdout.write(self.style.ERROR(f"Error: {e}. Please enter exactly 4 numeric digits."))
                continue

            pin_confirm = getpass.getpass("Confirm 4-digit PIN: ").strip()
            if pin != pin_confirm:
                self.stdout.write(self.style.ERROR("PINs do not match. Please try again.\n"))
                continue
            break

        # Optional password for Django admin users
        password = None
        if is_staff or is_superuser:
            while True:
                password = getpass.getpass("Enter Django Admin Password (required for admin/superuser): ").strip()
                if not password:
                    self.stdout.write(self.style.ERROR("Password cannot be empty for admin users."))
                    continue
                pw_confirm = getpass.getpass("Confirm Django Admin Password: ").strip()
                if password != pw_confirm:
                    self.stdout.write(self.style.ERROR("Passwords do not match. Please try again.\n"))
                    continue
                break

        # Check if user already exists
        user, created = User.objects.get_or_create(
            username=username,
            defaults={
                "full_name": full_name,
                "role": role,
                "is_staff": is_staff,
                "is_superuser": is_superuser,
            },
        )

        user.full_name = full_name
        user.role = role
        user.is_staff = is_staff
        user.is_superuser = is_superuser
        user.is_active = True
        user.set_pin(pin)

        if password:
            user.set_password(password)
        elif not user.has_usable_password():
            user.set_unusable_password()

        user.save()

        action = "Created" if created else "Updated"
        self.stdout.write(
            self.style.SUCCESS(
                f"\nSuccessfully {action} user '{user.username}' ({user.full_name}) with role '{user.get_role_display()}'. "
                f"[is_staff={user.is_staff}, is_superuser={user.is_superuser}]"
            )
        )

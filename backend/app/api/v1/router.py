from fastapi import APIRouter

from app.api.v1.endpoints import (
    admin,
    admin_catalog,
    admin_education,
    admin_imports,
    attempts,
    auth,
    catalog,
    click,
    education,
    education_billing,
    guardians,
    education_exams,
    education_tests,
    education_tools,
    me,
    notifications,
    payme,
    payments,
    plans,
    reviews,
    tests,
    two_factor,
    users,
)

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth.router)
api_router.include_router(two_factor.router)
api_router.include_router(users.router)
api_router.include_router(catalog.router)
api_router.include_router(me.router)
api_router.include_router(plans.router)
api_router.include_router(reviews.router)
api_router.include_router(reviews.admin_router)
api_router.include_router(tests.router)
api_router.include_router(attempts.router)
api_router.include_router(education.router)
api_router.include_router(education_tests.router)
api_router.include_router(education_exams.router)
api_router.include_router(education_tools.router)
api_router.include_router(education_billing.router)
api_router.include_router(guardians.parent_router)
api_router.include_router(guardians.student_router)
api_router.include_router(guardians.center_router)
api_router.include_router(guardians.admin_router)
api_router.include_router(notifications.router)
api_router.include_router(payments.router)
api_router.include_router(payme.router)
api_router.include_router(click.router)
api_router.include_router(admin.router)
api_router.include_router(admin_catalog.router)
api_router.include_router(admin_education.router)
api_router.include_router(education_billing.admin_router)
api_router.include_router(admin_imports.router)

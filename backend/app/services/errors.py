class ServiceError(Exception):
    """Business-rule violation. main.py turns it into an HTTP response with this status + message."""

    status_code = 400

    def __init__(self, message: str, *, details: dict | list | None = None):
        super().__init__(message)
        self.message = message
        self.details = details


class NotFound(ServiceError):
    status_code = 404


class Forbidden(ServiceError):
    status_code = 403


class Conflict(ServiceError):
    status_code = 409


class Invalid(ServiceError):
    status_code = 422


class BadRequest(ServiceError):
    status_code = 400

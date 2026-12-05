// Form pieces shared by every form: a password field with show/hide, a form-level error line,
// and a vertical form stack. Labels sit above fields (theme), errors say what to do.
import { useState } from "react";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Eye, EyeOff } from "lucide-react";

export function PasswordField(props) {
  const [show, setShow] = useState(false);
  return (
    <TextField
      type={show ? "text" : "password"}
      fullWidth
      {...props}
      slotProps={{
        ...props.slotProps,
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                onClick={() => setShow((s) => !s)}
                aria-label={show ? "Hide password" : "Show password"}
                aria-pressed={show}
                edge="end"
                sx={{ width: 40, height: 40 }}
              >
                {show ? <EyeOff size={18} strokeWidth={1.5} aria-hidden /> : <Eye size={18} strokeWidth={1.5} aria-hidden />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  );
}

/** A form-level error (wrong password, expired link). Announced, in absent ink, never a red box. */
export function FormError({ children, sx }) {
  if (!children) return null;
  return (
    <Typography role="alert" variant="body1" sx={[{ color: "status.absent.ink", textWrap: "pretty" }, ...(Array.isArray(sx) ? sx : [sx])]}>
      {children}
    </Typography>
  );
}

export function FormStack({ children, onSubmit, ...props }) {
  return (
    <Box
      component="form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.(e);
      }}
      {...props}
      sx={[{ display: "flex", flexDirection: "column", gap: 5 }, ...(Array.isArray(props.sx) ? props.sx : [props.sx])]}
    >
      {children}
    </Box>
  );
}

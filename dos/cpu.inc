; Keep the hot 386 path native. The AT build is assembled with CPU 286.
%ifdef AT286
cpu 286
%define fs ss
%define pushad pusha
%define popad popa
%define MEMORY 8000h
%macro movzx 2
 %ifidni %1,ax
    mov al,%2
    mov ah,0
 %elifidni %1,bx
    mov bl,%2
    mov bh,0
 %elifidni %1,cx
    mov cl,%2
    mov ch,0
 %elifidni %1,dx
    mov dl,%2
    mov dh,0
 %else
    push ax
    mov al,%2
    mov ah,0
    mov %1,ax
    pop ax
 %endif
%endmacro
; The 6502 translator stores its emulated carry in DH.
%macro setc 1
 %ifidni %1,dh
    sbb dh,dh
    neg dh
 %else
    mov %1,0
    jnc %%done
    mov %1,1
%%done:
 %endif
%endmacro
%macro setnc 1
    sbb %1,%1
    inc %1
%endmacro
%macro sete 1
    mov %1,0
    jne %%done
    mov %1,1
%%done:
%endmacro
%else
cpu 386
%define MEMORY 7000h
%endif

%macro store32 2
%ifdef AT286
    mov word [%1],(%2) & 0ffffh
    mov word [%1+2],(%2) >> 16
%else
    mov dword [%1],%2
%endif
%endmacro

%macro compare32 2
%ifdef AT286
    cmp word [%1+2],(%2) >> 16
    jne %%done
    cmp word [%1],(%2) & 0ffffh
%%done:
%else
    cmp dword [%1],%2
%endif
%endmacro

%macro newer 2
%ifdef AT286
    mov ax,[%1+2]
    cmp ax,[%2+2]
    jne %%done
    mov ax,[%1]
    cmp ax,[%2]
%%done:
%else
    mov eax,[%1]
    cmp eax,[%2]
%endif
%endmacro

%macro copy32 2
%ifdef AT286
    mov ax,[%2]
    mov [%1],ax
    mov ax,[%2+2]
    mov [%1+2],ax
%else
    mov eax,[%2]
    mov [%1],eax
%endif
%endmacro
%macro increment32 1
%ifdef AT286
    add word [%1],1
    adc word [%1+2],0
%else
    inc dword [%1]
%endif
%endmacro

%macro move_pixels 1
%ifdef AT286
    mov cx,(%1)/2
    rep movsw
%else
    mov cx,(%1)/4
    rep movsd
%endif
%endmacro
%macro set_sprite_bank 0
%ifdef AT286
    mov [cs:bank_segment],ax
%else
    mov gs,ax
%endif
%endmacro
%macro push_bank 0
%ifdef AT286
    push word [cs:bank_segment]
%else
    push gs
%endif
%endmacro

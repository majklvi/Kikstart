; External data for AdLib and surface effects.
%ifdef SCORE
menu_patch:
%rep 2
    db 21h,21h,22h,0eh,0f6h,0f4h,39h,69h,4
%endrep
    db 22h,21h,1ch,0ah,0e4h,0e4h,39h,29h,6
race_patch:
%rep 2
    db 01h,01h,20h,15h,0e6h,0f5h,58h,78h,4
%endrep
    db 22h,01h,1ch,12h,0e4h,0e5h,49h,69h,6

%else
; Modulator and carrier pairs for 20,40,60,80 followed by feedback.
instruments:
%rep 3
    db 21h,21h,24h,0bh,0f4h,0f3h,4ch,3ch,4
%endrep
    db 21h,21h,1bh,0eh,0f5h,0e2h,08h,09h,8
    db 22h,21h,23h,10h,0f5h,0e2h,09h,09h,6
    db 22h,21h,30h,0ah,0f5h,0f2h,09h,09h,0
    db 26h,21h,04h,12h,0f5h,0f5h,0ah,0ah,0eh
%rep 2
    db 23h,21h,14h,0bh,0f8h,0f7h,0dh,0dh,6
%endrep

wood_notes dw 0,305,515,925
tyre_notes dw 0,72,97,145
%endif
